import { expect, test } from 'bun:test';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dir, '..', '..', '..');
// Nested Bun startup can exceed four seconds under parallel CI load (#419).
const CHILD_TIMEOUT_MS = 15_000;
const TEST_TIMEOUT_MS = CHILD_TIMEOUT_MS + 5_000;

test.skipIf(process.platform === 'win32')('skipping the signing fixture does not start Cargo', async () => {
  const bin = await mkdtemp(join(tmpdir(), 'tiktools-no-packager-'));
  try {
    const invoked = join(bin, 'cargo-invoked');
    // Isolate PATH so the developer's installed cargo-packager cannot mask the skip.
    await writeFile(join(bin, 'cargo'), '#!/bin/sh\necho invoked > "$CARGO_INVOCATION"\nexit 1\n', { mode: 0o700 });
    const child = Bun.spawn([process.execPath, 'test', 'tests/bun/scripts/generate-update-manifest.test.ts'], {
      cwd: root,
      env: { ...process.env, PATH: bin, CARGO_INVOCATION: invoked },
      stdout: 'pipe',
      stderr: 'pipe',
      timeout: CHILD_TIMEOUT_MS,
    });
    const [stdout, stderr, code] = await Promise.all([
      new Response(child.stdout).text(),
      new Response(child.stderr).text(),
      child.exited,
    ]);
    expect(await Bun.file(invoked).exists()).toBe(false);
    expect(code, stdout + stderr).toBe(0);
    expect(stdout + stderr).toMatch(/\b1 skip\b/u);
  } finally {
    await rm(bin, { recursive: true, force: true });
  }
}, TEST_TIMEOUT_MS);
