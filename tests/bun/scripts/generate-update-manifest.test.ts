import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, test } from 'bun:test';
import { readWorkspaceVersion } from '../../../scripts/release/bump-version.ts';

const root = resolve(import.meta.dir, '..', '..', '..');
const VERIFY_BUILD_TIMEOUT_MS = 120_000;
const SIGNING_CASE_TIMEOUT_MS = VERIFY_BUILD_TIMEOUT_MS + 120_000;

// Only the signing case needs this build. Reuse its binary across all
// sign, verify and stage commands without running Cargo for a skipped test.
async function buildUpdateVerifier(): Promise<string> {
  const child = Bun.spawn(
    ['cargo', 'build', '--locked', '-p', 'tiktools-app-update', '--bin', 'verify-update'],
    { cwd: root, stdout: 'pipe', stderr: 'pipe', timeout: VERIFY_BUILD_TIMEOUT_MS },
  );
  function stopBuild(): void {
    if (child.exitCode === null) child.kill();
  }
  function onInterrupt(): never {
    stopBuild();
    process.exit(130);
  }
  function onTerminate(): never {
    stopBuild();
    process.exit(143);
  }
  process.once('exit', stopBuild);
  process.once('SIGINT', onInterrupt);
  process.once('SIGTERM', onTerminate);
  try {
    // Drain both pipes while waiting so a chatty build cannot stall.
    const [stdout, stderr, code] = await Promise.all([
      new Response(child.stdout).text(),
      new Response(child.stderr).text(),
      child.exited,
    ]);
    if (code !== 0) {
      throw new Error(
        `cargo build --locked -p tiktools-app-update --bin verify-update failed with exit code ${code}\n` +
        `--- stdout ---\n${stdout}\n--- stderr ---\n${stderr}`,
      );
    }
    return join(root, 'target', 'debug', process.platform === 'win32' ? 'verify-update.exe' : 'verify-update');
  } finally {
    stopBuild();
    process.off('exit', stopBuild);
    process.off('SIGINT', onInterrupt);
    process.off('SIGTERM', onTerminate);
  }
}

describe('signed release metadata', () => {
  test.skipIf(!Bun.which('cargo-packager'))('signs actual files and rejects tampering or missing credentials', async () => {
    const verifyBin = await buildUpdateVerifier();
    const dir = await mkdtemp(join(tmpdir(), 'tiktools-update-test-'));
    const version = readWorkspaceVersion(await readFile(join(root, 'Cargo.toml'), 'utf8'));
    const prerelease = version.includes('-');
    const env = {
      ...process.env,
      RELEASE_TAG: `v${version}`,
      CARGO_PACKAGER_SIGN_PRIVATE_KEY_PASSWORD: crypto.randomUUID(),
      TIKTOOLS_VERIFY_UPDATE_BIN: verifyBin,
    };
    async function run(args: string[], variables: Record<string, string | undefined>) {
      const child = Bun.spawn(args, { cwd: root, env: variables, stdout: 'pipe', stderr: 'pipe' });
      const [, , code] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited]);
      return code;
    }
    try {
      expect(await run(['cargo', 'packager', 'signer', 'generate', '--ci', '--path', join(dir, 'fixture-key')], env)).toBe(0);
      const signedEnv = {
        ...env,
        CARGO_PACKAGER_SIGN_PRIVATE_KEY: await readFile(join(dir, 'fixture-key'), 'utf8'),
        TIKTOOLS_UPDATE_PUBLIC_KEY: await readFile(join(dir, 'fixture-key.pub'), 'utf8'),
      };
      // Recovery keeps the current verifier through signing and channel restaging.
      const historical = join(dir, 'historical');
      const archives = join(dir, 'release-assets');
      const manifests = join(dir, 'manifests');
      await mkdir(archives);
      await mkdir(manifests);
      await writeFile(join(manifests, 'Cargo.toml'), '[workspace.package]\nversion = "4.2.2"\n');
      await writeFile(join(manifests, 'Packager.toml'), 'product-name = "TikTools"\nversion = "4.2.2"\n');
      await writeFile(join(manifests, 'package.json'), JSON.stringify({ version: '4.2.2' }));
      const recovery = { ...signedEnv, RELEASE_TAG: 'v4.2.2', TIKTOOLS_RELEASE_MANIFESTS: manifests, RELEASE_REPO: 'RemakeLive/remakelive-studio' };
      await writeFile(join(archives, 'TikTools-4.2.2-windows-x86_64-installer.exe'), 'old windows');
      await writeFile(join(archives, 'TikTools-4.2.2-x86_64-installer.AppImage'), 'old linux');
      const generate = ['bun', 'scripts/release/generate-update-manifest.ts'];
      expect(await run([...generate, '--sign', historical, archives], recovery)).toBe(0);
      expect(await Bun.file(join(archives, 'update.json')).exists()).toBe(false);
      expect(await readFile(join(historical, 'update.json'), 'utf8')).toContain('github.com/RemakeLive/TikTools-app/releases/download/v4.2.2/');
      const restage = ['bun', 'scripts/release/stage-update-channels.ts', historical, manifests, join(dir, 'restaged'), '--bootstrap'];
      expect(await run(restage, recovery)).toBe(0);
      await writeFile(join(manifests, 'package.json'), JSON.stringify({ version: '4.2.3' }));
      expect(await run([...generate, '--verify', historical], recovery)).not.toBe(0);

      const windows = join(dir, `RemakeLive-Studio-${version}-windows-x86_64-installer.exe`);
      const linux = join(dir, `RemakeLive-Studio-${version}-x86_64-installer.AppImage`);
      await writeFile(windows, 'windows fixture');
      await writeFile(linux, 'linux fixture');
      const script = ['bun', 'scripts/release/generate-update-manifest.ts'];
      expect(await run([...script, '--sign', dir], { ...signedEnv, CARGO_PACKAGER_SIGN_PRIVATE_KEY: undefined })).not.toBe(0);
      expect(await run([...script, '--sign', dir], signedEnv)).toBe(0);
      expect(await run([...script, '--verify', dir], signedEnv)).toBe(0);
      const manifest = JSON.parse(await readFile(join(dir, 'update.json'), 'utf8'));
      expect(manifest.platforms['linux-x86_64'].url).toBe(
        'https://github.com/RemakeLive/remakelive-studio/releases/download/v' + version +
        '/RemakeLive-Studio-' + version + '-x86_64-installer.AppImage',
      );
      const heads = join(dir, 'heads');
      const snapshot = join(dir, 'snapshot');
      await mkdir(heads);
      const stage = ['bun', 'scripts/release/stage-update-channels.ts', dir, heads];
      expect(await run([...stage, snapshot], signedEnv)).not.toBe(0);
      expect(await run([...stage, snapshot, '--bootstrap'], signedEnv)).toBe(0);
      if (prerelease) {
        expect(await readFile(join(snapshot, 'beta.json'), 'utf8')).toBe(await readFile(join(dir, 'update.json'), 'utf8'));
      } else {
        expect(await readFile(join(snapshot, 'stable.json'), 'utf8')).toBe(await readFile(join(dir, 'update.json'), 'utf8'));
        expect(await readFile(join(snapshot, 'beta.json'), 'utf8')).toBe(await readFile(join(dir, 'update.json'), 'utf8'));
      }
      const unchangedArgs = ['bun', 'scripts/release/stage-update-channels.ts', dir, snapshot, join(dir, 'unchanged')];
      if (prerelease) unchangedArgs.push('--allow-missing-stable');
      expect(await run(unchangedArgs, signedEnv)).toBe(0);
      if (!prerelease) {
        expect(await readFile(join(dir, 'unchanged', 'stable.json'), 'utf8')).toBe(await readFile(join(snapshot, 'stable.json'), 'utf8'));
      }
      const betaOnly = join(dir, 'beta-only');
      await mkdir(betaOnly);
      await copyFile(join(snapshot, 'beta.json'), join(betaOnly, 'beta.json'));
      await copyFile(join(snapshot, 'beta.json.sig'), join(betaOnly, 'beta.json.sig'));
      expect(await run([
        'bun', 'scripts/release/stage-update-channels.ts', dir, betaOnly, join(dir, 'from-beta'), '--allow-missing-stable',
      ], signedEnv)).toBe(0);
      if (!prerelease) {
        await copyFile(join(snapshot, 'stable.json'), join(heads, 'stable.json'));
        await copyFile(join(snapshot, 'stable.json.sig'), join(heads, 'stable.json.sig'));
        await writeFile(join(heads, 'stable.json'), '{"version":"99.0.0"}');
        expect(await run([...stage, join(dir, 'rejected')], signedEnv)).not.toBe(0);
        await rm(join(heads, 'stable.json.sig'));
        expect(await run([...stage, join(dir, 'incomplete')], signedEnv)).not.toBe(0);
      }
      await writeFile(linux, 'corrupt');
      expect(await run([...script, '--verify', dir], signedEnv)).not.toBe(0);
      expect(await run(['bun', 'scripts/release/stage-update-channels.ts', dir, snapshot, join(dir, 'bad-artifact')], signedEnv)).not.toBe(0);
      await writeFile(linux, 'linux fixture');
      await writeFile(join(dir, 'update.json'), '{"version":"99.0.0"}');
      expect(await run([...script, '--verify', dir], signedEnv)).not.toBe(0);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }, SIGNING_CASE_TIMEOUT_MS);
});
