/**
 * Follow a release pipeline end to end with visible phases and timeouts,
 * so a release never needs the GitHub web UI to know what is happening.
 *
 *   bun scripts/task.ts release watch [run-id] [--site-run exact-site-run-id]
 *   bun scripts/task.ts release watch <run-id> --replacement-site-run <site-run-id>
 *
 * Without arguments it attaches to the newest release workflow run. It then
 * reports job-level transitions as they happen, waits for the live update
 * feed, follows the documentation deploy recorded by that release attempt,
 * (for historical releases) and extracts error lines when anything goes red.
 * New releases publish documentation separately from TikTools-site. Ctrl+C is always
 * safe: the pipeline lives in CI, this only detaches the terminal.
 */
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { parseGitHubRepository } from '../lib/git-tools.ts';
import { matchesWorkflowRun, releaseSiteReceiptName, sitePublicationVerified, siteRunFromReceipt } from '../lib/release-site-run.mjs';

const repositoryRoot = resolve(import.meta.dir, '../..');

function fail(message: string): never {
  console.error(`\nrelease watch failed: ${message}`);
  process.exit(1);
}

async function gh(args: string[], budgetMs = 30_000): Promise<string> {
  const child = Bun.spawn(['gh', ...args], { cwd: repositoryRoot, stdout: 'pipe', stderr: 'pipe', timeout: budgetMs });
  // Read pipes concurrently so neither gh nor the watcher can deadlock on a full pipe.
  const [code, out, err] = await Promise.all([
    child.exited, new Response(child.stdout).text(), new Response(child.stderr).text(),
  ]);
  if (code !== 0) throw new Error(`gh ${args.join(' ')}: ${err.trim().slice(-400) || `exit ${code}`}`);
  return out.trim();
}

async function api<T>(endpoint: string, query: string, budgetMs?: number): Promise<T> {
  return JSON.parse(await gh(['api', endpoint, '--jq', query], budgetMs)) as T;
}

function remoteRepo(remote: string): string {
  // The remotes are maintainer-local names; read the URL instead of hardcoding.
  const url = process.env[`TIKTOOLS_${remote.toUpperCase()}_REPO`];
  if (url) return url;
  throw new Error('unresolved');
}

async function repoOf(remote: string): Promise<string> {
  try { return remoteRepo(remote); } catch { /* fall through */ }
  const process = Bun.spawn(['git', 'remote', 'get-url', remote], { cwd: repositoryRoot, stdout: 'pipe', stderr: 'pipe' });
  if (await process.exited !== 0) fail(`git remote ${remote} not found`);
  const url = (await new Response(process.stdout).text()).trim();
  return parseGitHubRepository(url) ?? fail(`cannot parse owner/repo from ${remote} url`);
}

interface Job { name: string; status: string; conclusion: string | null; steps: Array<{ name: string; conclusion: string | null; status: string }> }
interface Run {
  id: number;
  path: string;
  event: string;
  head_branch: string;
  head_sha: string;
  run_attempt: number;
  created_at: string;
  status: string;
  conclusion: string | null;
}

function elapsed(since: number): string {
  const seconds = Math.max(0, Math.round((Date.now() - since) / 1000));
  return `${Math.floor(seconds / 60)}m${String(seconds % 60).padStart(2, '0')}s`;
}
function sinceStart(): string {
  return elapsed(startGlobal);
}

async function extractFailure(runId: string, repo: string): Promise<void> {
  console.error('\n--- failing step error lines ---');
  const child = Bun.spawn(['gh', 'run', 'view', runId, '-R', repo, '--log-failed'], { cwd: repositoryRoot, stdout: 'pipe', stderr: 'ignore', timeout: 20_000 });
  const [log] = await Promise.all([new Response(child.stdout).text(), child.exited]);
  const lines = log.split('\n').filter((line) => /error|failed|✗|✘/i.test(line) && !/0 (errors|failed)/.test(line)).map((line) => line.replace(/^.*Z /, '').trim()).filter(Boolean);
  for (const line of lines.slice(-12)) console.error(`  ${line.slice(0, 180)}`);
  if (!lines.length) console.error('  (no error lines extracted)');
  console.error(`--- full log: gh run view ${runId} -R ${repo} --log-failed ---`);
}

async function readRun(runId: string, repo: string, budgetMs?: number): Promise<Run> {
  return api(`repos/${repo}/actions/runs/${runId}`,
    '{id, path, event, head_branch, head_sha, run_attempt, created_at, status, conclusion}', budgetMs);
}

async function watchRun(runId: string, repo: string, kind: 'release' | 'site', label: string,
  timeoutMinutes: number, branch?: string): Promise<{ run: Run; jobs: Job[] }> {
  console.log(`\n== ${label} (run ${runId}, timeout ${timeoutMinutes}m)`);
  const states = new Map<string, string>();
  const deadline = Date.now() + timeoutMinutes * 60_000;
  let heartbeat = 0;
  for (;;) {
    const budget = () => Math.max(1, Math.min(30_000, deadline - Date.now()));
    const run = await readRun(runId, repo, budget());
    if (!matchesWorkflowRun(run, kind, runId, branch)) {
      throw new Error(`run ${runId} is not the expected ${kind} workflow and ref in ${repo}`);
    }
    const jobs = await api<Job[]>(`repos/${repo}/actions/runs/${runId}/attempts/${run.run_attempt}/jobs?per_page=100`,
      '.jobs | map({name, status, conclusion, steps: (.steps | map({name, status, conclusion}))})', budget());
    let anyFailed: Job | undefined;
    for (const job of jobs) {
      const key = `${run.run_attempt}:${job.name}`;
      const state = job.conclusion ?? job.status;
      if (states.get(key) !== state) {
        states.set(key, state);
        const active = !job.conclusion ? job.steps.find((step) => step.status === 'in_progress') : undefined;
        console.log(`  [${sinceStart()}] ${job.name}: ${state}${active ? ` — ${active.name}` : ''}`);
      }
      if (job.conclusion && job.conclusion !== 'success' && job.conclusion !== 'skipped') anyFailed = job;
    }
    if (anyFailed || (run.status === 'completed' && run.conclusion !== 'success')) {
      if (anyFailed) {
        console.error(`\n  ✗ ${anyFailed.name}: ${anyFailed.conclusion} at step "${anyFailed.steps.find((step) => step.conclusion === 'failure')?.name ?? 'unknown'}"`);
      }
      await extractFailure(runId, repo);
      throw new Error(`${label} failed (run ${runId}, attempt ${run.run_attempt})`);
    }
    if (run.status === 'completed' && run.conclusion === 'success' && jobs.length > 0 && jobs.every((job) => job.conclusion)) {
      const current = await readRun(runId, repo, budget());
      // A re-run can start between the metadata poll and the job response.
      if (current.run_attempt === run.run_attempt && current.status === 'completed' && current.conclusion === 'success') {
        return { run, jobs };
      }
    }
    if (Date.now() >= deadline) throw new Error(`${label} exceeded its ${timeoutMinutes}m budget — inspect run ${runId}`);
    if (++heartbeat % 6 === 0) console.log(`  … still running (${sinceStart()} total)`);
    await Bun.sleep(Math.min(20_000, Math.max(1, deadline - Date.now())));
  }
}

async function readSiteReceipt(run: Run, actionsRepo: string, releaseRepo: string): Promise<string> {
  const runId = String(run.id);
  const name = releaseSiteReceiptName(runId, run.run_attempt);
  const repoPath = `repos/${actionsRepo}/actions/runs/${runId}/artifacts?per_page=2&name=${name}`;
  const artifacts = await api<{ total_count: number; artifacts: Array<{ name: string; expired: boolean }> }>(
    repoPath, '{total_count, artifacts: [.artifacts[] | {name, expired}]}');
  if (artifacts.total_count !== 1 || artifacts.artifacts.length !== 1 ||
      artifacts.artifacts[0].name !== name || artifacts.artifacts[0].expired !== false) {
    throw new Error(`documentation unverified: release run ${runId} attempt ${run.run_attempt} has no unique, unexpired dispatch receipt; historical releases may not have one`);
  }

  const directory = await mkdtemp(join(tmpdir(), 'tiktools-release-watch-'));
  try {
    await gh(['run', 'download', runId, '-R', actionsRepo, '--name', name, '--dir', directory]);
    const receipt = JSON.parse(await readFile(join(directory, 'receipt.json'), 'utf8')) as unknown;
    const siteRun = siteRunFromReceipt(receipt, {
      actionsRepository: actionsRepo, releaseRepository: releaseRepo,
      runId, runAttempt: run.run_attempt, tag: run.head_branch, sha: run.head_sha,
    });
    if (!siteRun) throw new Error('documentation unverified: dispatch receipt does not belong to this release attempt and repository');
    return siteRun;
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

const startGlobal = Date.now();
const actionsRepo = await repoOf(process.env.TIKTOOLS_ACTIONS_REMOTE ?? 'fork');
const releaseRemoteName = process.env.TIKTOOLS_RELEASE_REMOTE ?? 'origin';
const explicitReleaseRepo = process.env[`TIKTOOLS_${releaseRemoteName.toUpperCase()}_REPO`];
const releaseRepo = await repoOf(releaseRemoteName);
// The feed check below must attest the endpoint shipped clients read. A
// clone whose release remote still points at a fork or a previous owner
// would otherwise verify (and report) against the wrong Pages site.
if (!explicitReleaseRepo && releaseRepo.toLowerCase() !== 'remakelive/tiktools-app') {
  fail(`${releaseRemoteName} resolves to ${releaseRepo}, expected RemakeLive/TikTools-app; fix the remote or set TIKTOOLS_${releaseRemoteName.toUpperCase()}_REPO explicitly`);
}

async function main(): Promise<void> {
  const cliArgs = process.argv.slice(2);
  const refIndex = cliArgs.indexOf('--ref');
  const expectedRef = refIndex >= 0 ? cliArgs[refIndex + 1] : undefined;
  if (refIndex >= 0 && (!expectedRef || expectedRef.startsWith('-'))) throw new Error('--ref requires a tag name');
  const siteIndex = cliArgs.indexOf('--site-run');
  const explicitSiteRun = siteIndex >= 0 ? cliArgs[siteIndex + 1] : undefined;
  if (siteIndex >= 0 && !/^[1-9][0-9]*$/u.test(explicitSiteRun ?? '')) {
    throw new Error('--site-run requires the exact numeric site run ID from the release dispatch');
  }
  const replacementIndex = cliArgs.indexOf('--replacement-site-run');
  const replacementSiteRun = replacementIndex >= 0 ? cliArgs[replacementIndex + 1] : undefined;
  if (replacementIndex >= 0 && !/^[1-9][0-9]*$/u.test(replacementSiteRun ?? '')) {
    throw new Error('--replacement-site-run requires the exact numeric ID of the replacement site run');
  }
  if (explicitSiteRun && replacementSiteRun) {
    throw new Error('--site-run and --replacement-site-run are mutually exclusive');
  }
  const optionValues = new Set([refIndex, siteIndex, replacementIndex]
    .filter((index) => index >= 0).map((index) => index + 1));
  let runId = cliArgs.find((arg, index) => !arg.startsWith('-') && !optionValues.has(index));
  if (explicitSiteRun && !runId && !expectedRef) {
    throw new Error('--site-run requires a specific release run ID or --ref');
  }
  if (replacementSiteRun && !runId && !expectedRef) {
    throw new Error('--replacement-site-run requires a specific release run ID or --ref');
  }
  if (!runId && expectedRef) {
    // Wait briefly for this tag to enter Actions; never attach to a different tag.
    const deadline = Date.now() + 120_000;
    for (;;) {
      runId = await gh(['run', 'list', '-R', actionsRepo, '--workflow', 'release.yml', '--event', 'push',
        '--branch', expectedRef, '--limit', '1', '--json', 'databaseId,headBranch',
        '--jq', `.[] | select(.headBranch == ${JSON.stringify(expectedRef)}) | .databaseId`]);
      if (runId) break;
      if (Date.now() >= deadline) throw new Error(`no release workflow run appeared for ${expectedRef}`);
      await Bun.sleep(5_000);
    }
  }
  if (!runId) {
    runId = await gh(['run', 'list', '-R', actionsRepo, '--workflow', 'release.yml', '--event', 'push',
      '--limit', '1', '--json', 'databaseId', '--jq', '.[0].databaseId // empty']);
  }
  if (!/^[1-9][0-9]*$/u.test(runId)) throw new Error('no valid release workflow run ID found');

  const meta = await readRun(runId, actionsRepo);
  if (!matchesWorkflowRun(meta, 'release', runId, expectedRef)) throw new Error(`run ${runId} is not the expected tag-triggered release workflow in ${actionsRepo}`);
  const version = meta.head_branch.slice(1);
  console.log(`release pipeline ${runId} on ${meta.head_branch} — Ctrl+C detaches safely, CI continues`);

  const { run: releaseRun, jobs: releaseJobs } = await watchRun(runId, actionsRepo, 'release', 'build + publish', 45, meta.head_branch);
  console.log('  ✓ build + publish green');

  // Check the live feed independently of the workflow's own check.
  console.log('\n== update feed (timeout 10m)');
  const channel = version.includes('-') ? 'beta' : 'stable';
  const feedUrl = `https://${releaseRepo.split('/')[0]}.github.io/${releaseRepo.split('/')[1]}/updates/${channel}.json`;
  const feedDeadline = Date.now() + 10 * 60_000;
  for (;;) {
    const signal = AbortSignal.timeout(Math.max(1, Math.min(15_000, feedDeadline - Date.now())));
    const response = await fetch(feedUrl, { signal }).catch(() => null);
    if (response?.ok) {
      const data = await response.json().catch(() => null) as { version?: string } | null;
      if (data?.version === version) { console.log(`  ✓ feed serving ${version}`); break; }
    }
    if (Date.now() >= feedDeadline) throw new Error(`feed ${feedUrl} not serving ${version} after 10m`);
    await Bun.sleep(Math.min(20_000, Math.max(1, feedDeadline - Date.now())));
  }

  // Older release runs recorded an app-local deployment receipt. New runs
  // explicitly mark documentation as standalone, so a missing legacy receipt
  // is not mistaken for a completed site deploy (or for a failed app release).
  const standalonePublication = releaseJobs.some((job) => job.conclusion === 'success' &&
    job.steps.some((step) => step.name === 'Report manual documentation publication' && step.conclusion === 'success'));
  if (standalonePublication) {
    if (explicitSiteRun || replacementSiteRun) {
      throw new Error('--site-run and --replacement-site-run apply only to historical app-local documentation runs');
    }
    console.log('\nrelease ' + meta.head_branch + ': assets and feed verified; documentation publishes separately.');
    console.log('  Site workflow: https://github.com/RemakeLive/TikTools-site/actions/workflows/site.yml');
    return;
  }

  let siteRun: string;
  let verifiedLink = true;
  try {
    siteRun = await readSiteReceipt(releaseRun, actionsRepo, releaseRepo);
  } catch (error) {
    if (!explicitSiteRun) throw error;
    siteRun = explicitSiteRun;
    verifiedLink = false;
    console.log('  Using an operator-supplied site run; the original dispatch link cannot be verified.');
  }
  if (explicitSiteRun && explicitSiteRun !== siteRun) {
    throw new Error('--site-run does not match the recorded documentation dispatch');
  }
  if (replacementSiteRun) {
    if (replacementSiteRun === siteRun) throw new Error('the replacement must differ from the original documentation run');
    const original = await readRun(siteRun, actionsRepo);
    if (!matchesWorkflowRun(original, 'site', siteRun) ||
        original.status !== 'completed' || original.conclusion !== 'cancelled') {
      throw new Error(`original documentation run ${siteRun} is not a completed, cancelled site deployment`);
    }
    const replacement = await readRun(replacementSiteRun, actionsRepo);
    if (!matchesWorkflowRun(replacement, 'site', replacementSiteRun) ||
        !(Date.parse(replacement.created_at) > Date.parse(original.created_at))) {
      throw new Error(`replacement ${replacementSiteRun} is not a newer site deployment on remake`);
    }
    const { jobs } = await watchRun(replacementSiteRun, actionsRepo, 'site', 'replacement documentation deploy', 20);
    if (!sitePublicationVerified(jobs)) {
      throw new Error(`documentation unverified: replacement ${replacementSiteRun} did not publish and verify the exact live manifest`);
    }
    const currentOriginal = await readRun(siteRun, actionsRepo);
    if (!matchesWorkflowRun(currentOriginal, 'site', siteRun) ||
        currentOriginal.run_attempt !== original.run_attempt ||
        currentOriginal.status !== 'completed' || currentOriginal.conclusion !== 'cancelled') {
      throw new Error(`original documentation run ${siteRun} changed during replacement verification`);
    }
    console.log(`\nrelease ${meta.head_branch}: assets and feed verified; original documentation run ${siteRun} was cancelled. Replacement ${replacementSiteRun} verified separately, not attributed to the release dispatch.`);
    return;
  }
  const original = verifiedLink ? await readRun(siteRun, actionsRepo) : undefined;
  if (original && matchesWorkflowRun(original, 'site', siteRun) &&
      original.status === 'completed' && original.conclusion === 'cancelled') {
    throw new Error(`original documentation run ${siteRun} was cancelled. If a newer site deployment already exists, verify it separately with: bun scripts/task.ts release watch ${runId} --replacement-site-run <site-run-id>`);
  }
  const { jobs } = await watchRun(siteRun, actionsRepo, 'site', 'documentation deploy', 20);
  if (!sitePublicationVerified(jobs)) {
    throw new Error(`documentation unverified: site run ${siteRun} did not publish and verify the exact live manifest`);
  }
  console.log('  ✓ documentation deploy verified the live manifest');

  if (verifiedLink) {
    console.log(`\nrelease ${meta.head_branch} fully published: assets live, feed serving, docs deployed (${sinceStart()} total)`);
  } else {
    console.log(`\nrelease ${meta.head_branch}: assets and feed verified; site run ${siteRun} verified separately (original dispatch unverified)`);
  }
}

await main().catch((error: unknown) => fail(error instanceof Error ? error.message : String(error)));
