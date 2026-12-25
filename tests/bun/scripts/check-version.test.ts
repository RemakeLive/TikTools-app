import { describe, expect, test } from 'bun:test';
import { chmod, copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { readWorkspaceVersion } from '../../../scripts/release/bump-version.ts';
import { validateVersions } from '../../../scripts/release/check-version.ts';

describe('release version validation', () => {
  test('rejects the historical v0.5.0 tag with 0.3.3 manifests', () => {
    expect(() => validateVersions('0.3.3', '0.3.3', 'v0.5.0', '0.3.3')).toThrow();
  });
  test('accepts matching prerelease versions', () => {
    expect(validateVersions('1.0.0-beta.1', '1.0.0-beta.1', 'v1.0.0-beta.1', '1.0.0-beta.1')).toBe('1.0.0-beta.1');
  });
  test('rejects malformed tags and mismatched binary', () => {
    for (const tag of ['1.0.0', 'v01.0.0', 'v1.0.0-beta..1', 'v1.0.0-01', 'v1.0.0/evil']) {
      expect(() => validateVersions('1.0.0', '1.0.0', tag)).toThrow();
    }
    expect(() => validateVersions('1.0.0', '1.0.0', 'v1.0.0', '0.9.0')).toThrow();
  });
  test.skipIf(process.platform === 'win32')('CLI rejects a binary reporting a different version', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'tiktools-version-test-'));
    try {
      const binary = join(dir, 'desktop');
      await writeFile(binary, '#!/bin/sh\nprintf "0.3.3\\n"\n');
      await chmod(binary, 0o755);
      const root = resolve(import.meta.dir, '..', '..', '..');
      const version = readWorkspaceVersion(await readFile(join(root, 'Cargo.toml'), 'utf8'));
      const child = Bun.spawn([process.execPath, 'scripts/release/check-version.ts', '--binary'], {
        cwd: root,
        env: { ...process.env, RELEASE_TAG: `v${version}`, RELEASE_BINARY: binary },
        stdout: 'pipe', stderr: 'pipe',
      });
      const [stderr, code] = await Promise.all([new Response(child.stderr).text(), child.exited]);
      expect(code).not.toBe(0);
      expect(stderr).toContain('desktop binary version');
    } finally { await rm(dir, { recursive: true, force: true }); }
  });

});

test('release CLIs reject stale local pins before writing, even with a matching external crate', async () => {
  const root = await mkdtemp(join(tmpdir(), 'tiktools-lock-'));
  try {
    const scripts = join(root, 'scripts/release');
    await mkdir(scripts, { recursive: true });
    for (const file of ['bump-version.ts', 'check-version.ts']) {
      await copyFile(resolve(import.meta.dir, '../../../scripts/release', file), join(scripts, file));
    }
    const run = (name: string, ...args: string[]) => Bun.spawnSync([process.execPath, join(scripts, name + '.ts'), ...args], {
      cwd: root, env: { ...process.env, RELEASE_TAG: 'v1.0.0' },
    });
    const manifests = {
      'Cargo.toml': '[workspace]\nmembers = ["member"]\n[workspace.package]\nversion = "1.0.0"\n',
      'package.json': '{"version":"1.0.0"}',
      'Packager.toml': 'version = "1.0.0"\n',
    };
    for (const [file, text] of Object.entries(manifests)) await writeFile(join(root, file), text);
    expect(run('check-version', '--source', root).exitCode).toBe(0);
    await mkdir(join(root, 'member'));
    await writeFile(join(root, 'member/Cargo.toml'), '[package]\nname = "demo"\nversion.workspace = true\n');
    const external = '[[package]]\nname = "demo"\nversion = "1.0.0"\nsource = "registry+external"\n';
    const lock = join(root, 'Cargo.lock');
    for (const local of ['', '[[package]]\nname = "demo"\nversion = "0.9.0"\n']) {
      await writeFile(lock, external + local);
      for (const result of [run('bump-version', '1.1.0'), run('check-version')]) {
        expect(result.exitCode).toBe(1);
        expect(result.stderr.toString()).toMatch(/Cargo.lock.*demo/);
      }
      for (const [file, text] of Object.entries(manifests)) expect(await readFile(join(root, file), 'utf8')).toBe(text);
      expect(await readFile(lock, 'utf8')).toBe(external + local);
    }
    await writeFile(lock, external + '[[package]]\r\nname = "demo"\r\nversion = "1.0.0"\r\n');
    expect(run('bump-version', '1.1.0').exitCode).toBe(0);
    expect(await readFile(lock, 'utf8')).toBe(external + '[[package]]\r\nname = "demo"\r\nversion = "1.1.0"\r\n');
  } finally { await rm(root, { recursive: true, force: true }); }
});
