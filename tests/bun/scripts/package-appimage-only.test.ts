import { expect, test } from 'bun:test';
import { chmod, cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { readWorkspaceVersion } from '../../../scripts/release/bump-version.ts';

const root = resolve(import.meta.dir, '..', '..', '..');

test.skipIf(process.platform !== 'linux' || process.arch !== 'x64')('stages only the AppImage payload and preserves an existing archive', async () => {
  const work = await mkdtemp(join(tmpdir(), 'tiktools-stage-'));
  try {
    const fixtures = [
      'Cargo.toml', 'package.json', 'Packager.toml', 'LICENSE', 'README.md',
      'scripts/release/package-release.ts', 'scripts/release/bump-version.ts', 'scripts/release/check-version.ts',
      'scripts/lib/provider-packaging.ts', 'scripts/lib/fs-artifacts.ts',
      'scripts/lib/provider-release.ts', 'scripts/lib/release-assets.ts',
      'scripts/lib/standalone-tools.ts', 'scripts/tools.lock.json',
    ];
    await mkdir(join(work, 'scripts/lib'), { recursive: true });
    for (const file of fixtures) {
      await cp(join(root, file), join(work, file));
    }
    const version = readWorkspaceVersion(await readFile(join(root, 'Cargo.toml'), 'utf8'));
    const binary = join(work, 'desktop');
    await writeFile(binary, `#!/bin/sh\nprintf '%s\\n' '${version}'\n`);
    await chmod(binary, 0o755);
    await mkdir(join(work, 'dist/web'), { recursive: true });
    await writeFile(join(work, 'dist/web/index.html'), '<p>desktop fixture</p>');
    await mkdir(join(work, 'release'));
    const archive = join(work, 'release', `RemakeLive-Studio-${version}-linux-x86_64.tar.gz`);
    await writeFile(archive, 'keep original package');

    const result = Bun.spawnSync([process.execPath, 'scripts/release/package-release.ts', '--stage-only'], {
      cwd: work,
      env: {
        ...process.env, RELEASE_PLATFORM: 'linux-x86_64', RELEASE_TAG: `v${version}`,
        RELEASE_BINARY: binary, RELEASE_TOOLCHAIN_BINARY: binary,
        TIKTOOLS_NO_BUNDLED_PROVIDERS: '1', TIKTOOLS_TIKTOK_PROVIDER_SOURCE: '',
      },
    });

    expect(result.stderr.toString()).toBe('');
    expect(result.exitCode).toBe(0);
    expect(await readFile(archive, 'utf8')).toBe('keep original package');
    expect(await Bun.file(join(work, 'release/staging/RemakeLive-Studio/tiktools-toolchain')).exists()).toBe(true);
    expect(await Bun.file(join(work, 'release/staging/RemakeLive-Studio/web/index.html')).exists()).toBe(true);
    expect(await Bun.file(join(work, 'release/staging/RemakeLive-Studio/providers/org.remakelive.tiktok/provider.json')).exists()).toBe(false);
  } finally {
    await rm(work, { recursive: true, force: true });
  }
});
