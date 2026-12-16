import { expect, test } from 'bun:test';
import { chmod, cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

async function measureLanes(mode: 'success' | 'lint-fails') {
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
    const p = Bun.spawn([process.execPath, script, '--parallel'], {
      cwd: root,
      env: { ...process.env, GITHUB_ACTIONS: 'true', PROBE_ROOT: root, PROBE_MODE: mode, PROBE_BUN: stub },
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
  expect(r.checks).toBe('bun\nvitest\n');
  // Browser-lane argv contract (formerly regex-pinned on source): the
  // diagnostic build goes to the e2e cache dir, and Playwright runs the
  // full suite serially-parameterized with snapshot updates off.
  expect(r.argv).toContain('frontend-lint-after-ci-selector');
  expect(r.argv).toContain('frontend-build');
  expect(r.argv).toContain('--outDir');
  expect(r.argv).toContain('playwright/.cache/e2e-web');
  expect(r.argv).toContain('--workers=3');
  expect(r.argv).toContain('--update-snapshots=none');
  expect(r.argv).not.toContain('--grep');
  expect(r.argv).not.toContain('continue-on-error');
});

test.skipIf(process.platform !== 'linux')('browser diagnostics still finish when lint fails; the frontend job fails', async () => {
  const r = await measureLanes('lint-fails');
  expect(r.code, r.stderr).toBe(1);
  expect(r.browserDone).toBe(true);
  expect(r.checks).toBe('');
  expect(r.stderr).toContain('exit 7');
});
