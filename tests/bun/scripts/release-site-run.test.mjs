import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import {
  matchesWorkflowRun, releaseSiteReceiptName, sitePublicationVerified, siteRunFromReceipt,
} from '../../../scripts/lib/release-site-run.mjs';

const source = (path) => readFileSync(new URL(`../../../${path}`, import.meta.url), 'utf8');
const sha = 'a'.repeat(40);
const identity = {
  actionsRepository: 'owner/tiktools-fork', releaseRepository: 'RemakeLive/TikTools-app',
  runId: '100', runAttempt: 2, tag: 'v4.7.1', sha,
};
const receipt = {
  version: 1, actionsRepository: identity.actionsRepository, releaseRepository: identity.releaseRepository,
  releaseRunId: Number(identity.runId), releaseRunAttempt: identity.runAttempt,
  releaseTag: identity.tag, releaseSha: identity.sha, siteRunId: 105,
};
const publish = {
  name: 'Publish manifest-owned paths with CAS', conclusion: 'success', steps: [
    { name: 'Reapply site files to the current target branch', conclusion: 'success' },
    { name: 'Verify the published site manifest', conclusion: 'success' },
  ],
};

test('only the exact release repository, attempt, tag and commit can select its site run', () => {
  assert.equal(releaseSiteReceiptName('100', 2), 'release-site-dispatch-100-2');
  assert.equal(siteRunFromReceipt(receipt, identity), '105');
  assert.equal(siteRunFromReceipt({ ...receipt, actionsRepository: identity.actionsRepository.toUpperCase() }, identity), '105');
  for (const [key, value] of Object.entries({
    version: 2, actionsRepository: 'different/tiktools', releaseRepository: 'different/tiktools',
    releaseRunId: 104, releaseRunAttempt: 1, releaseTag: 'v4.7.0', releaseSha: 'b'.repeat(40),
    siteRunId: 100,
  })) {
    assert.equal(siteRunFromReceipt({ ...receipt, [key]: value }, identity), undefined, key);
  }
  for (const siteRunId of [undefined, null, 0, -2, '105', 105.5, Number.MAX_SAFE_INTEGER + 1]) {
    assert.equal(siteRunFromReceipt({ ...receipt, siteRunId }, identity), undefined);
  }
  assert.equal(siteRunFromReceipt(null, identity), undefined);
});

test('exact run metadata identifies the expected workflow, triggering event and ref', () => {
  const release = { id: 100, path: '.github/workflows/release.yml', event: 'push', head_branch: 'v4.7.1', head_sha: sha, run_attempt: 2 };
  const site = { id: 105, path: '.github/workflows/site.yml', event: 'workflow_dispatch', head_branch: 'remake', head_sha: 'b'.repeat(40), run_attempt: 1 };
  assert.equal(matchesWorkflowRun(release, 'release', '100', 'v4.7.1'), true);
  assert.equal(matchesWorkflowRun(release, 'release', '100', 'v4.7.0'), false);
  assert.equal(matchesWorkflowRun(site, 'site', '105'), true);
  assert.equal(matchesWorkflowRun({ ...site, path: '.github/workflows/site.yml@refs/heads/remake' }, 'site', '105'), true);
  assert.equal(matchesWorkflowRun(site, 'site', '104'), false);
  assert.equal(matchesWorkflowRun(release, 'site', '100'), false);
  for (const [key, value] of Object.entries({
    path: '.github/workflows/site.yml.bak', event: 'push', head_branch: 'v4.7.1', head_sha: 'wrong', run_attempt: 0,
  })) assert.equal(matchesWorkflowRun({ ...site, [key]: value }, 'site', '105'), false, key);
});

test('a green build, a Forge experiment and a skipped manifest never prove publication', () => {
  const build = { name: 'Check and assemble static site', conclusion: 'success', steps: [] };
  const forge = { name: 'Forge target codegen (manual only)', conclusion: 'success', steps: [] };
  const skipped = { ...publish, conclusion: 'skipped', steps: [] };
  assert.equal(sitePublicationVerified([build, publish]), true);
  assert.equal(sitePublicationVerified([build, skipped]), false);
  assert.equal(sitePublicationVerified([forge, skipped]), false);
  assert.equal(sitePublicationVerified([build, { ...publish, steps: [] }]), false);
  assert.equal(sitePublicationVerified([build, { ...publish, steps: [publish.steps[1]] }]), false);
  assert.equal(sitePublicationVerified([publish, publish]), false);
  for (const conclusion of ['skipped', 'failure', null]) {
    assert.equal(sitePublicationVerified([{ ...publish, steps: [
      publish.steps[0], { ...publish.steps[1], conclusion },
    ] }]), false, String(conclusion));
  }
});

const fixtureRequired = process.env.TIKTOOLS_REQUIRE_RELEASE_FIXTURES === '1';
const hasTools = (...commands) => process.platform !== 'win32' && commands.every((command) =>
  spawnSync(command, ['--version'], { stdio: 'ignore', timeout: 2_000 }).status === 0);
const maybeSkip = (...commands) => !fixtureRequired && !hasTools(...commands);

test('real dispatch shell writes its own exact receipt only when GitHub returns a safe ID', {
  skip: maybeSkip('bash', 'jq'),
}, () => {
  const release = source('.github/workflows/release.yml');
  const script = release.split('      - name: Dispatch documentation deploy\n')[1]
    ?.split('        run: |\n')[1]?.split('\n      - name: ')[0];
  assert.ok(script);
  assert.match(release, /name: release-site-dispatch-\$\{\{ github\.run_id \}\}-\$\{\{ github\.run_attempt \}\}/u);
  assert.match(release, /id: site-receipt\s+continue-on-error: true\s+env:\s+GH_TOKEN: \$\{\{ github\.token \}\}/u);
  assert.match(release, /path: \$\{\{ runner\.temp \}\}\/tiktools-release-site\/receipt\.json/u);
  const directory = mkdtempSync(join(tmpdir(), 'tiktools-release-dispatch-test-'));
  const runner = join(directory, 'runner.sh');
  try {
    // Mock only the network boundary, not jq, shell validation or file output.
    writeFileSync(runner, `gh() {
      test "$1" = api && test "$2" = --method && test "$3" = POST &&
      test "$5" = 'Accept: application/vnd.github+json' &&
      test "$7" = 'X-GitHub-Api-Version: 2026-03-10' &&
      test "$8" = "repos/$GITHUB_REPOSITORY/actions/workflows/site.yml/dispatches" &&
      test "${'${10}'}" = ref=remake && test "${'${12}'}" = 'inputs[publish]=true' &&
      test "${'${14}'}" = return_run_details=true || return 2
      test "$MOCK_DISPATCH_STATUS" = 0 || return "$MOCK_DISPATCH_STATUS"
      printf '%s' "$MOCK_DISPATCH"
    }
    ${script}`);
    const run = (output, overrides = {}) => spawnSync('bash', [runner], { encoding: 'utf8', timeout: 5_000, env: {
      ...process.env, MOCK_DISPATCH: output, MOCK_DISPATCH_STATUS: '0', RUNNER_TEMP: directory,
      GITHUB_REPOSITORY: receipt.actionsRepository, GITHUB_SERVER_URL: 'https://github.com',
      GITHUB_RUN_ID: String(receipt.releaseRunId), GITHUB_RUN_ATTEMPT: String(receipt.releaseRunAttempt),
      GITHUB_SHA: receipt.releaseSha, RELEASE_TAG: receipt.releaseTag, RELEASE_REPO: receipt.releaseRepository,
      GITHUB_STEP_SUMMARY: join(directory, 'summary'), ...overrides,
    } });
    const file = join(directory, 'tiktools-release-site', 'receipt.json');
    const rejected = run('{"workflow_run_id":105}', { MOCK_DISPATCH_STATUS: '22' });
    assert.equal(rejected.status, 1);
    assert.match(rejected.stdout, /Could not dispatch/u);
    assert.throws(() => readFileSync(file), { code: 'ENOENT' });
    for (const invalid of ['', '{}', '{"workflow_run_id":"105"}', '{"workflow_run_id":1.5}', '{"workflow_run_id":9007199254740992}']) {
      const unknown = run(invalid);
      assert.equal(unknown.status, 0, unknown.stderr);
      assert.match(unknown.stdout, /accepted the documentation dispatch without an exact run ID/u);
      assert.match(unknown.stdout, /scripts\/release\/release-watch\.ts 100 --site-run <site-run-id>/u);
      assert.throws(() => readFileSync(file), { code: 'ENOENT' });
    }
    const result = run('{"workflow_run_id":105}');
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(JSON.parse(readFileSync(file, 'utf8')), receipt);
    assert.match(result.stdout, /\/actions\/runs\/105/u);
    assert.match(readFileSync(join(directory, 'summary'), 'utf8'), /\/actions\/runs\/105 \(release attempt 2\)/u);
    const recovery = /bun scripts\/release\/release-watch\.ts 100 --site-run 105/u;
    assert.match(result.stdout, recovery);
    assert.match(readFileSync(join(directory, 'summary'), 'utf8'), recovery);
    // A stale/invalid temp path or an unavailable summary must not turn a
    // successful dispatch into a failed release or lose the exact command.
    const blockedDir = join(directory, 'no-receipt');
    mkdirSync(blockedDir);
    writeFileSync(join(blockedDir, 'tiktools-release-site'), 'not a directory');
    const blockedOutput = join(directory, 'no-receipt-output');
    mkdirSync(join(blockedOutput, 'tiktools-release-site', 'receipt.json.tmp'), { recursive: true });
    for (const temp of [blockedDir, blockedOutput]) {
      const recovered = run('{"workflow_run_id":105}', { RUNNER_TEMP: temp, GITHUB_STEP_SUMMARY: directory });
      assert.equal(recovered.status, 0, recovered.stderr);
      assert.match(recovered.stdout, recovery);
      assert.match(recovered.stdout, /Could not save the documentation step summary/u);
      assert.match(recovered.stdout, /Could not write the documentation receipt/u);
      assert.throws(() => readFileSync(join(temp, 'tiktools-release-site', 'receipt.json')));
    }
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test('the published site and compiler experiment cannot run in the same mode', () => {
  const workflow = source('.github/workflows/site.yml');
  assert.match(workflow, /run-name:.*'Forge compiler \(manual\)'/u);
  assert.match(workflow, /build:\n    name: Check and assemble static site\n    if: inputs.mode != 'forge'/u);
  assert.match(workflow, /inputs.mode != 'forge' && inputs.publish/u);
  assert.match(workflow, /forge-compiler:(?:.|\n)*?if: inputs.mode == 'forge'(?:.|\n)*?timeout-minutes: 10/u);
  assert.match(workflow, /Refuse publication in Forge mode\n        if: inputs.publish/u);
});

test('release watch uses receipt ownership and exact child attempt rather than listing site runs', () => {
  const watcher = source('scripts/release/release-watch.ts');
  assert.match(watcher, /actions\/runs\/\$\{runId\}\/attempts\/\$\{run\.run_attempt\}\/jobs/u);
  assert.match(watcher, /run', 'download', runId, '-R', actionsRepo, '--name', name/u);
  assert.match(watcher, /sitePublicationVerified\(jobs\)/u);
  assert.doesNotMatch(watcher, /'--workflow', 'site\.yml'/u);
});

const replacementModes = ['replacement', 'replacement-original-ok', 'replacement-older', 'replacement-skips-publication',
  'replacement-wrong-ref', 'replacement-no-receipt', 'replacement-original-changed', 'replacement-same', 'replacement-both'];
const watcherModes = ['successful', 'legacy', 'expired', 'stale', 'wrong-ref', 'skipped', 'recover', 'mismatch', 'cancelled', ...replacementModes];

function checkWatcherMode(mode) {
  const directory = mkdtempSync(join(tmpdir(), 'tiktools-release-watch-test-'));
  const gh = join(directory, 'gh');
  const transcript = join(directory, 'gh-calls');
  const preload = join(directory, 'feed.mjs');
  const watcher = fileURLToPath(new URL('../../../scripts/release/release-watch.ts', import.meta.url));
  try {
    writeFileSync(preload, `
      globalThis.fetch = async (url) => {
        if (url !== 'https://RemakeLive.github.io/TikTools-app/updates/stable.json') {
          throw new Error('Unexpected URL: ' + url);
        }
        return Response.json({version: '4.7.1'});
      };
    `);
    writeFileSync(gh, `#!/usr/bin/env node
      const fs = require('node:fs');
      const path = require('node:path');
      const args = process.argv.slice(2);
      const { MOCK_MODE, MOCK_CALLS, MOCK_RECEIPT, MOCK_PUBLISH } = process.env;
      fs.appendFileSync(MOCK_CALLS, JSON.stringify(args) + '\\n');
      const receipt = JSON.parse(MOCK_RECEIPT);
      const repo = receipt.actionsRepository;
      const root = 'repos/' + repo + '/actions/runs/';
      const name = 'release-site-dispatch-100-2';
      const format = (value) => console.log(JSON.stringify(value));
      const run = (id, workflow, event, branch, attempt, created_at = '2026-12-12T01:00:00Z') => ({
        id, path: '.github/workflows/' + workflow + '.yml', event, head_branch: branch,
        head_sha: receipt.releaseSha, run_attempt: attempt, status: 'completed', conclusion: 'success', created_at,
      });
      const jobs = [{ name: 'Publish verified draft', status: 'completed', conclusion: 'success', steps: [] }];
      switch (args.slice(0, 2).join(' ')) {
        case 'api ' + root + '100': format(run(100, 'release', 'push', 'v4.7.1', 2)); break;
        case 'api ' + root + '100/attempts/2/jobs?per_page=100': format(jobs); break;
        case 'api ' + root + '100/artifacts?per_page=2&name=' + name: {
          const artifacts = ['legacy', 'recover', 'replacement-no-receipt'].includes(MOCK_MODE) ? [] : [{ name, expired: MOCK_MODE === 'expired' }];
          format({ total_count: artifacts.length, artifacts });
          break;
        }
        case 'run download': {
          if (args.slice(2, 7).join() !== ['100', '-R', repo, '--name', name].join() || args[7] !== '--dir') process.exit(81);
          if (MOCK_MODE === 'stale') receipt.releaseRunAttempt = 1;
          fs.writeFileSync(path.join(args[8], 'receipt.json'), JSON.stringify(receipt));
          break;
        }
        case 'api ' + root + '105': {
          const original = run(105, 'site', 'workflow_dispatch', MOCK_MODE === 'wrong-ref' ? 'v4.7.1' : 'remake', 4);
          if ((MOCK_MODE.startsWith('replacement') && MOCK_MODE !== 'replacement-original-ok') || MOCK_MODE === 'cancelled') {
            original.conclusion = 'cancelled';
          }
          if (MOCK_MODE === 'replacement-original-changed' && fs.readFileSync(MOCK_CALLS, 'utf8').includes('/106/attempts/1/jobs')) {
            original.run_attempt++;
          }
          format(original); break;
        }
        case 'api ' + root + '105/attempts/4/jobs?per_page=100': {
          const publish = JSON.parse(MOCK_PUBLISH);
          if (MOCK_MODE === 'skipped') { publish.conclusion = 'skipped'; publish.steps = []; }
          format([publish]); break;
        }
        case 'api ' + root + '106': {
          format(run(106, 'site', 'workflow_dispatch', MOCK_MODE === 'replacement-wrong-ref' ? 'main' : 'remake', 1,
            MOCK_MODE === 'replacement-older' ? '2026-12-12T00:59:59Z' : '2026-12-12T01:00:01Z'));
          break;
        }
        case 'api ' + root + '106/attempts/1/jobs?per_page=100': {
          const publish = JSON.parse(MOCK_PUBLISH);
          if (MOCK_MODE === 'replacement-skips-publication') { publish.conclusion = 'skipped'; publish.steps = []; }
          format([publish]); break;
        }
        default: console.error('Unexpected gh call', ...args); process.exit(82);
      }
    `, { mode: 0o700 });

    writeFileSync(transcript, '');
    const recovery = mode === 'recover' ? ['--site-run', '105'] : mode === 'mismatch' ? ['--site-run', '106'] : [];
    if (replacementModes.includes(mode)) {
      recovery.push('--replacement-site-run', mode === 'replacement-same' ? '105' : '106');
      if (mode === 'replacement-both') recovery.push('--site-run', '105');
    }
    const result = spawnSync('bun', ['--preload', preload, watcher, '100', ...recovery], { encoding: 'utf8', timeout: 8_000, env: {
      ...process.env, PATH: `${directory}:${process.env.PATH}`,
      TIKTOOLS_ACTIONS_REMOTE: 'fork', TIKTOOLS_RELEASE_REMOTE: 'origin',
      TIKTOOLS_FORK_REPO: identity.actionsRepository, TIKTOOLS_ORIGIN_REPO: identity.releaseRepository,
      MOCK_MODE: mode, MOCK_CALLS: transcript, MOCK_RECEIPT: JSON.stringify(receipt), MOCK_PUBLISH: JSON.stringify(publish),
    } });
    const calls = readFileSync(transcript, 'utf8');
    assert.equal(result.status, ['successful', 'recover', 'replacement'].includes(mode) ? 0 : 1, `${mode}: ${result.stderr}`);
    assert.equal(result.stdout.includes('fully published'), mode === 'successful', mode);
    assert.equal(calls.includes('/actions/runs/105'),
      !['legacy', 'expired', 'stale', 'mismatch', 'replacement-no-receipt', 'replacement-same', 'replacement-both'].includes(mode), mode);
    assert.equal(calls.includes('/actions/runs/105/attempts/4/jobs'), ['successful', 'skipped', 'recover'].includes(mode), mode);
    assert.equal(result.stdout.includes('original dispatch unverified'), mode === 'recover');
    assert.equal(calls.includes('/actions/runs/106/attempts/1/jobs'),
      ['replacement', 'replacement-skips-publication', 'replacement-original-changed'].includes(mode), mode);
    assert.equal(result.stdout.includes('verified separately, not attributed to the release dispatch'), mode === 'replacement', mode);
    if (mode === 'cancelled') assert.match(result.stderr, /--replacement-site-run <site-run-id>/u);
    if (mode === 'replacement-original-changed') assert.match(result.stderr, /changed during replacement verification/u);
    if (mode === 'replacement-original-ok') assert.match(result.stderr, /not a completed, cancelled site deployment/u);
    assert.doesNotMatch(calls, /run","list|\/actions\/workflows\/site/u);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

for (const mode of watcherModes) {
  test(`release watch: ${mode}`, { skip: maybeSkip('bun') }, () => checkWatcherMode(mode));
}
