// #232: reuse only the successful CI run for the exact PR merge tested on remake.
import { runSync } from '../lib/process-node.mjs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';

const validSha = (s) => typeof s === 'string' && /^[a-f0-9]{40}$/.test(s);
const repo = 'RemakeLive/remakelive-studio';

export function checkout(sha) {
  if (!validSha(sha)) return null;
  const result = runSync('git', ['log', '-1', '--format=%H %T %P'], {
    timeout: 5000,
  });
  if (result.status !== 0) return null;
  const [commit, tree, base, head, extra] = result.stdout.trim().split(' ');
  return commit === sha && !extra && [tree, base, head].every(validSha) ? { tree, base, head } : null;
}

export function proofFor(merge, selection) {
  const flags = ['docs', 'frontend', 'rust', 'rustVariants', 'msrv', 'desktop', 'checkLiveFeed', 'checkDemo', 'checkNativeDevBroker'];
  if (!merge || ![merge.base, merge.head, merge.tree].every(validSha) || !flags.every((key) => typeof selection[key] === 'boolean')) return '';
  const inputs = [merge.base, merge.head, merge.tree, ...flags.map((key) => selection[key]), selection.rustCrates ?? ''];
  return createHash('sha256').update(JSON.stringify(inputs)).digest('hex');
}

function get(path) {
  // Public metadata keeps workflow_call compatible with contents-only callers.
  const json = execFileSync('curl', ['-q', '-fsS', 'https://api.github.com/repos/' + repo + '/' + path], {
    encoding: 'utf8', timeout: 6000, maxBuffer: 2 ** 20, stdio: ['ignore', 'pipe', 'ignore'],
  });
  return JSON.parse(json);
}

export function verifiedRun({ event, sha, merge, proof, report = () => {} }, api = get) {
  const rejected = (reason) => {
    report(reason);
    return null;
  };
  if (!merge) return rejected('checkout-not-a-two-parent-merge');
  if (!proof || !validSha(sha) || event.after !== sha || event.before !== merge.base ||
      event.ref !== 'refs/heads/remake' || event.forced !== false || event.repository?.full_name !== repo) return rejected('ineligible-push');
  let request = 'associated-pulls';
  try {
    const pulls = api(`commits/${sha}/pulls`);
    if (!Array.isArray(pulls) || pulls.length !== 1) return rejected('ambiguous-associated-pull');
    const [pr] = pulls;
    if (!Number.isSafeInteger(pr.number) || !pr.merged_at || pr.merge_commit_sha !== sha ||
        pr.base?.ref !== 'remake' || pr.base.sha !== merge.base || pr.head?.sha !== merge.head ||
        pr.head.repo?.full_name !== repo) return rejected('different-or-unmerged-pull');

    request = 'workflow-runs';
    const { workflow_runs: runs } = api(`actions/workflows/ci.yml/runs?event=pull_request&head_sha=${merge.head}&per_page=1`);
    const run = runs?.[0];
    if (!Number.isSafeInteger(run?.id) || !Number.isSafeInteger(run.run_attempt) ||
        run.event !== 'pull_request' || run.path !== '.github/workflows/ci.yml' ||
        run.head_repository?.full_name !== repo || run.head_sha !== merge.head ||
        run.status !== 'completed' || run.conclusion !== 'success' ||
        !(Date.parse(run.updated_at) <= Date.parse(pr.merged_at))) return rejected('no-eligible-workflow-run');

    request = 'required-check-jobs';
    const { jobs } = api(`actions/runs/${run.id}/attempts/${run.run_attempt}/jobs?per_page=100`);
    const checks = jobs.filter((job) => job.name === 'CI checks');
    if (checks.length !== 1 || checks[0].conclusion !== 'success') return rejected('required-check-not-successful');
    const label = `Verified PR #${pr.number} ${proof}`;
    return checks[0].steps.some((step) => step.name === label && step.conclusion === 'success') ? run.id : rejected('merge-proof-not-found');
  } catch (error) {
    // Log only fixed categories and curl's numeric exit code, never response data.
    const status = Number.isInteger(error?.status) ? `curl-${error.status}` : 'unavailable';
    return rejected(`${request}-${status}`);
  }
}
