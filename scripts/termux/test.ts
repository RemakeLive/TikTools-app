#!/usr/bin/env node
// Termux test matrix with an isolated TIKTOOLS_HOME. Replaces scripts/termux/test.sh.
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { checkoutProvider, checkoutPluginRuntime, checkoutToolchain } from '../lib/checkout-provider.ts';
import { cargoJobs, hostTriple, repoRoot, run } from './common.ts';

const scratch = mkdtempSync(join(process.env.TMPDIR || process.env.HOME || tmpdir(), 'tt-tests.'));
let failed = false;

try {
  const env: NodeJS.ProcessEnv = { ...process.env, CARGO_BUILD_JOBS: cargoJobs(), RUST_TEST_THREADS: process.env.RUST_TEST_THREADS || '2' };
  for (const name of ['TIKTOOLS_SESSION_COOKIE', 'TIKTOOLS_DATA_DIR', 'TIKTOOLS_PLUGINS_DIR', 'TIKTOOLS_PLUGIN_DATA_DIR', 'TIKTOOLS_LOG_DIR', 'TIKTOOLS_TEMP_DIR']) {
    delete env[name];
  }
  env.TIKTOOLS_HOME = join(scratch, 'home');
  env.TIKTOOLS_BUILTIN_PLUGINS_DIR = join(scratch, 'builtin');
  env.TIKTOOLS_DEV_PLUGINS_DIR = join(scratch, 'development');

  const cargoTest = (args: string[]) => run('cargo', ['test', ...args, '--locked'], { env, inherit: true });
  const report = (ok: boolean, label: string) => {
    if (ok) {
      console.log(`PASS: ${label}`);
    } else {
      console.error(`FAIL: ${label}`);
      failed = true;
    }
  };

  if (!env.TIKTOOLS_TOOLCHAIN_BIN) {
    const tools = join(scratch, 'toolchain');
    mkdirSync(tools);
    checkoutToolchain(repoRoot, tools);
    const target = join(repoRoot, 'target/tools/termux');
    const build = run('cargo', ['build', '--locked', '--manifest-path', join(tools, 'Cargo.toml'), '--target-dir', target, '-p', 'tiktools-toolchain'], { env, inherit: true });
    if (build.status !== 0) throw new Error('Plugin compiler build failed');
    env.TIKTOOLS_TOOLCHAIN_BIN = join(target, 'debug/tiktools-toolchain');
  }

  for (const crate of ['tiktools-cli', 'tiktools-control-api', 'tiktools-client', 'tiktools-core', 'tiktools-provider-host']) {
    const result = cargoTest(['-p', crate]);
    if (result.status === 0) {
      console.log(`PASS: ${crate}`);
    } else {
      console.error(`FAIL: ${crate}`);
      failed = true;
    }
  }
  const provider = join(scratch, 'provider');
  mkdirSync(provider);
  checkoutProvider(repoRoot, provider);
  report(cargoTest(['--manifest-path', join(provider, 'Cargo.toml')]).status === 0, 'standalone TikTok provider');
  report(cargoTest(['-p', 'tiktools-core', '--features', 'persistence,provider-runtime,http']).status === 0, 'core with CLI capabilities');

  if (hostTriple().includes('android')) {
    const runtime = join(scratch, 'runtime');
    mkdirSync(runtime);
    checkoutPluginRuntime(repoRoot, runtime);
    const loader = ['--manifest-path', join(runtime, 'Cargo.toml'), '-p', 'tiktools-plugin-loader', '--no-default-features'];
    report(
      cargoTest([...loader, '--test', 'android_portable']).status === 0,
      'Android portable plugin probes',
    );
    report(
      cargoTest([...loader, '--lib', 'process::tests::']).status === 0,
      'process framing, environment, timeouts and cleanup',
    );
  } else {
    console.log('SKIPPED: Android portable plugin probes (native Android required)');
  }
  console.log('SKIPPED: SQLite stress in the default core build (executed with persistence in the full capability suite)');
  console.log('SKIPPED: desktop, frontend, real TikTok authentication/network, external native plugins and desktop native-addon fixtures');
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
process.exit(failed ? 1 : 0);
