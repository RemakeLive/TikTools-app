import { expect, test } from 'bun:test';
import { defined } from '../../shared/index.ts';
import { chmod, cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

async function measureLanes(mode: 'success' | 'lint-fails', args = ['--parallel']) {
  const root = await mkdtemp(join(tmpdir(), 'frontend-ci-lanes-'));
  try {
    const scripts = join(root, 'scripts');
    const copies = ['frontend-ci.ts', 'lib/process-runner.ts', 'lib/test-runner.ts', 'lib/frontend-e2e-path.ts', 'lib/external-plugins.ts'];
    for (const name of copies) {
      const target = join(scripts, name);
      await mkdir(dirname(target), { recursive: true });
      await cp(join(import.meta.dirname, '../../../scripts', name), target);
    }
    const stub = join(root, 'fake-bun');
    // Verify both lanes reached their first operation before either completes.
    // Only shell stubs are concurrent here; this never launches a real suite.
    await cp(join(import.meta.dirname, '../../fixtures/ci/frontend-bun-stub.sh'), stub);
    await chmod(stub, 0o700);
    await writeFile(join(scripts, 'with-ubuntu-apt.sh'), '#!/bin/bash\nexec "$@"\n');
    const script = join(scripts, 'frontend-ci.ts');
    await writeFile(script, (await readFile(script, 'utf8')).replace('const bun = process.execPath;', "const bun = process.env.PROBE_BUN ?? '';"));
    const p = Bun.spawn([process.execPath, script, ...args], {
      cwd: root,
      env: {
        ...process.env, GITHUB_ACTIONS: 'true', PROBE_ROOT: root, PROBE_MODE: mode,
        PROBE_BUN: stub, PROBE_BROWSER_ONLY: String(args.includes('--browser-only')),
        PROBE_CHECKS_ONLY: String(args.includes('--checks-only')),
      },
      stdout: 'pipe', stderr: 'pipe',
    });
    const [code, stdout, stderr] = await Promise.all([
      p.exited, new Response(p.stdout).text(), new Response(p.stderr).text(),
    ]);
    return { code, stdout, stderr, browserDone: await Bun.file(join(root, 'browser-done')).exists(),
      checks: await readFile(join(root, 'checks'), 'utf8').catch(() => ''),
      argv: await readFile(join(root, 'argv'), 'utf8').catch(() => '') };
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

test.skipIf(process.platform !== 'linux')('both hosted frontend lanes overlap and finish, without skipping a suite', async () => {
  const r = await measureLanes('success');
  expect(r.code, r.stderr).toBe(0);
  expect(r.browserDone).toBe(true);
  expect(r.checks).toBe(process.arch === 'x64' ? 'remake-ui\nbun\nvitest\n' : 'bun\nvitest\n');
  // Browser-lane argv contract (formerly regex-pinned on source): the
  // diagnostic build goes to the e2e cache dir, and Playwright runs the
  // full suite with snapshot updates off. The stub records one argument
  // per line, so flags match exactly (not as substrings of joined argv).
  const argv = r.argv.split('\n');
  expect(argv).toContain('frontend-lint-after-ci-selector');
  expect(argv).toContain('frontend-build');
  const outDir = argv.indexOf('--outDir');
  expect(outDir).toBeGreaterThanOrEqual(0);
  expect(defined(argv[outDir + 1], 'the --outDir value')).toContain('playwright/.cache/e2e-web');
  expect(argv).toContain('--workers=3');
  expect(argv).toContain('--update-snapshots=none');
  expect(argv).not.toContain('--grep');
});

test.skipIf(process.platform !== 'linux')('browser diagnostics still finish when lint fails; the frontend job fails', async () => {
  const r = await measureLanes('lint-fails');
  expect(r.code, r.stderr).toBe(1);
  expect(r.browserDone).toBe(true);
  expect(r.checks).toBe('');
  expect(r.stderr).toContain('exit 7');
});

test.skipIf(process.platform !== 'linux')('browser-only shard uploads a blob report without repeating unit checks', async () => {
  const r = await measureLanes('success', ['--browser-only', '--shard=3/4']);
  expect(r.code, r.stderr).toBe(0);
  expect(r.browserDone).toBe(true);
  expect(r.checks).toBe('');
  const argv = r.argv.split('\n');
  expect(argv).toContain('--shard=3/4');
  expect(argv).toContain('--reporter=blob');
  expect(argv).not.toContain('frontend-lint-after-ci-selector');
});

test.skipIf(process.platform !== 'linux')('checks-only runs every fast suite without starting a browser', async () => {
  const r = await measureLanes('success', ['--checks-only']);
  expect(r.code, r.stderr).toBe(0);
  expect(r.browserDone).toBe(false);
  expect(r.checks).toBe(process.arch === 'x64' ? 'remake-ui\nbun\nvitest\n' : 'bun\nvitest\n');
  expect(r.argv).not.toContain('playwright');
  expect(r.argv).not.toContain('--maxWorkers=2');
});
