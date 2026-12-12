const RELEASE_WORKFLOW = '.github/workflows/release.yml';
const SITE_WORKFLOW = '.github/workflows/site.yml';
const SITE_PUBLISH_JOB = 'Publish manifest-owned paths with CAS';
const REQUIRED_SITE_STEPS = [
  'Reapply site files to the current target branch',
  'Verify the published site manifest',
];

function positiveInteger(value) {
  return Number.isSafeInteger(value) && value > 0;
}

export function releaseSiteReceiptName(runId, runAttempt) {
  return `release-site-dispatch-${runId}-${runAttempt}`;
}

export function siteRunFromReceipt(receipt, { actionsRepository, releaseRepository, runId, runAttempt, tag, sha }) {
  if (receipt?.version !== 1 ||
      typeof receipt.actionsRepository !== 'string' || receipt.actionsRepository.toLowerCase() !== actionsRepository.toLowerCase() ||
      typeof receipt.releaseRepository !== 'string' || receipt.releaseRepository.toLowerCase() !== releaseRepository.toLowerCase() ||
      !positiveInteger(receipt.releaseRunId) || String(receipt.releaseRunId) !== runId ||
      !positiveInteger(receipt.releaseRunAttempt) || receipt.releaseRunAttempt !== runAttempt ||
      receipt.releaseTag !== tag || receipt.releaseSha !== sha ||
      !positiveInteger(receipt.siteRunId) || String(receipt.siteRunId) === runId) {
    return undefined;
  }
  return String(receipt.siteRunId);
}

export function matchesWorkflowRun(run, kind, runId, branch) {
  if (!positiveInteger(run?.id) || String(run.id) !== runId || !positiveInteger(run.run_attempt) ||
      typeof run.path !== 'string' || typeof run.head_branch !== 'string' ||
      typeof run.head_sha !== 'string' || !/^[0-9a-f]{40}$/u.test(run.head_sha)) {
    return false;
  }
  const [path] = run.path.split('@', 1);
  if (kind === 'release') {
    return path === RELEASE_WORKFLOW && run.event === 'push' &&
      /^v[0-9]+\.[0-9]+\.[0-9]+(?:[-+][0-9A-Za-z.+-]+)?$/u.test(run.head_branch) &&
      (!branch || run.head_branch === branch);
  }
  return kind === 'site' && path === SITE_WORKFLOW && run.event === 'workflow_dispatch' && run.head_branch === 'remake';
}

export function sitePublicationVerified(jobs) {
  const published = jobs.filter((job) => job.name === SITE_PUBLISH_JOB);
  return published.length === 1 && published[0].conclusion === 'success' &&
    REQUIRED_SITE_STEPS.every((name) => {
      const steps = published[0].steps.filter((step) => step.name === name);
      return steps.length === 1 && steps[0].conclusion === 'success';
    });
}
