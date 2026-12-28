import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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
  actionsRepository: 'RemakeLive/remakelive-studio', releaseRepository: 'RemakeLive/remakelive-studio',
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

test('the app release never deploys documentation or requests cross-repository publication', () => {
  const release = source('.github/workflows/release.yml');
  const step = release.split('      - name: Report manual documentation publication\n')[1]?.split('\n  publish-crates:')[0];
  assert.ok(step);
  assert.match(step, /remakelive-studio-site\/actions\/workflows\/site\.yml/u);
  assert.doesNotMatch(release, /Dispatch documentation deploy|\/actions\/workflows\/site\.yml\/dispatches|SITE_DISPATCH_TOKEN|release-site-dispatch-/u);
  assert.doesNotMatch(step, /gh api|gh workflow|curl|secrets\./u);
});

test('site publication and the compiler experiment are separate workflows', () => {
  const publish = source('.github/workflows/demo-publish.yml');
  const forge = source('.github/workflows/forge.yml');
  assert.match(publish, /inputs.publish && github\.ref == 'refs\/heads\/remake'/u);
  assert.doesNotMatch(publish, /forge/iu);
  assert.match(forge, /forge-compiler:(?:.|\n)*?timeout-minutes: 10/u);
  assert.doesNotMatch(forge, /publish/u);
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
const watcherModes = ['manual', 'standalone', 'standalone-explicit', 'successful', 'legacy', 'expired', 'stale', 'wrong-ref', 'skipped', 'recover', 'mismatch', 'cancelled', ...replacementModes];

function checkWatcherMode(mode) {
  const directory = mkdtempSync(join(tmpdir(), 'tiktools-release-watch-test-'));
  const gh = join(directory, 'gh');
  const transcript = join(directory, 'gh-calls');
  const preload = join(directory, 'feed.mjs');
  const watcher = fileURLToPath(new URL('../../../scripts/release/release-watch.ts', import.meta.url));
  try {
    writeFileSync(preload, `
      globalThis.fetch = async (url) => {
        if (url !== 'https://remakelive.stream/remakelive-studio/updates/stable.json') {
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
      const jobs = [{ name: 'publish GitHub release', status: 'completed', conclusion: 'success', steps:
        MOCK_MODE.startsWith('standalone') ? [{ name: 'Report manual documentation publication', status: 'completed', conclusion: 'success' }] : [] }];
      if (MOCK_MODE === 'manual') {
        jobs[0].steps.push({ name: 'Hold verified manual prerelease for installer checks', status: 'completed', conclusion: 'success' });
      }
      switch (args.slice(0, 2).join(' ')) {
        case 'api ' + root + '100': format(run(100, 'release', 'push', MOCK_MODE === 'manual' ? 'v4.8.0-alpha.7' : 'v4.7.1', 2)); break;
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
    if (mode === 'standalone-explicit') recovery.push('--site-run', '105');
    if (replacementModes.includes(mode)) {
      recovery.push('--replacement-site-run', mode === 'replacement-same' ? '105' : '106');
      if (mode === 'replacement-both') recovery.push('--site-run', '105');
    }
    const result = spawnSync('bun', ['--preload', preload, watcher, '100', ...recovery], { encoding: 'utf8', timeout: 8_000, env: {
      ...process.env, PATH: `${directory}:${process.env.PATH}`,
      MOCK_MODE: mode, MOCK_CALLS: transcript, MOCK_RECEIPT: JSON.stringify(receipt), MOCK_PUBLISH: JSON.stringify(publish),
    } });
    const calls = readFileSync(transcript, 'utf8');
    if (mode === 'manual') {
      assert.equal(result.status, 0, result.stderr);
      assert.match(result.stdout, /prepared as a verified draft/u);
      assert.doesNotMatch(result.stdout, /feed serving|fully published/u);
      assert.doesNotMatch(calls, /\/artifacts|\/actions\/runs\/105/u);
      return;
    }
    assert.equal(result.status, ['standalone', 'successful', 'recover', 'replacement'].includes(mode) ? 0 : 1, `${mode}: ${result.stderr}`);
    if (mode.startsWith('standalone')) {
      assert.doesNotMatch(calls, /\/artifacts|\/actions\/runs\/105/u);
      if (mode === 'standalone') assert.match(result.stdout, /documentation publishes separately/u);
      else assert.match(result.stderr, /only to historical app-local documentation runs/u);
      return;
    }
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

test('app artifact publication notifies the standalone site for validation only', {
  skip: maybeSkip('bash', 'jq'),
}, () => {
  const workflow = source('.github/workflows/demo-publish.yml');
  const script = workflow
    .split('      - name: Dispatch site validation without publication\n')[1]
    ?.split('        run: |\n')[1];
  assert.ok(script);
  const directory = mkdtempSync(join(tmpdir(), 'tiktools-site-notification-test-'));
  try {
    const stub = `gh() {
      test "$1" = api && test "$2" = --method && test "$3" = POST &&
      test "$4" = repos/RemakeLive/remakelive-studio-site/dispatches &&
      test "$5" = --input && test "$6" = "$RUNNER_TEMP/dispatch.json" || return 2
    }`;
    const run = (token) => spawnSync('bash', ['-c', `${stub}\n${script}`], {
      encoding: 'utf8',
      env: { ...process.env, GH_TOKEN: token, GITHUB_SHA: sha, RUNNER_TEMP: directory },
    });
    const skipped = run('');
    assert.equal(skipped.status, 0, skipped.stderr);
    assert.match(skipped.stdout, /validation was not requested/u);
    const payload = join(directory, 'dispatch.json');
    assert.throws(() => readFileSync(payload), { code: 'ENOENT' });

    const notified = run('fixture-only');
    assert.equal(notified.status, 0, notified.stderr);
    assert.deepEqual(JSON.parse(readFileSync(payload, 'utf8')), {
      event_type: 'site-api-updated',
      client_payload: { source: sha },
    });
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test('release and recovery publish from the official repository with its workflow token', () => {
  for (const workflow of ['release', 'release-recover', 'feed', 'demo-publish']) {
    const text = source(`.github/workflows/${workflow}.yml`);
    assert.ok(text.includes('if [ "$GITHUB_REPOSITORY" != "RemakeLive/remakelive-studio" ]'));
    assert.ok(text.includes('RELEASE_REPO: ${{ github.repository }}'));
    assert.ok(text.includes('GH_TOKEN: ${{ github.token }}'));
    assert.doesNotMatch(text, /vars\.RELEASE_REPO/u);
  }
  const recovery = source('.github/workflows/release-recover.yml');
  assert.ok(recovery.includes('node "$RUNNER_TEMP/tiktools-recovery-tooling/'));
  assert.ok(recovery.includes('node "$env:RUNNER_TEMP/tiktools-recovery-tooling/'));
});
