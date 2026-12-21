import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runBoundedBuild } from '../lib/bounded-build.mjs';

const root = fileURLToPath(new URL('../..', import.meta.url));
const cargoWrapper = fileURLToPath(new URL('../build/cargo-with-linker.mjs', import.meta.url));
const applications = ['tiktools-cli', 'tiktools-desktop'];
const modes = [
  { packageFeatures: [], provider: 'aws-lc-rs' },
  { packageFeatures: ['--no-default-features', '--features', 'tls-ring'], provider: 'ring' },
];

export function verifyProviderGraph(graph, expected) {
  const rows = graph.trim().split(/\r?\n/).map((line) => {
    const [pkg, features = ''] = line.replace(/ \(\*\)$/, '').split('|');
    return { pkg, features: features.split(',') };
  });
  const providers = new Set(['ring', 'aws-lc-rs', 'aws_lc_rs']);
  for (const name of ['tiktools-tls', 'rustls']) {
    const entries = rows.filter(({ pkg }) => pkg.startsWith(`${name} v`));
    const versions = new Set(entries.map(({ pkg }) => pkg));
    if (versions.size !== 1 || entries.some(({ features }) => !features.includes(expected)
      || features.some((feature) => providers.has(feature)
        && feature.replaceAll('_', '-') !== expected))) {
      throw new Error(`Expected exactly one ${name} version using only ${expected}: ${JSON.stringify(entries)}`);
    }
  }
  if (expected === 'ring' && rows.some(({ pkg }) => /^aws-lc-(rs|sys|fips-sys) v/.test(pkg))) {
    throw new Error('The ring production graph still includes an AWS-LC package');
  }
}

const appBuilds = { cli: applications[0], desktop: applications[1] };
const providerModes = { default: modes[0], ring: modes[1] };
const usage = 'Usage: node scripts/ci/verify-tls-providers.mjs [--graphs-only | --check-apps | --check-app <cli|desktop> <default|ring>]';

export function planProviderVerification(args) {
  const [mode, app, provider] = args;
  if (mode === '--check-app' && args.length === 3
      && Object.hasOwn(appBuilds, app) && Object.hasOwn(providerModes, provider)) {
    return { applications: [appBuilds[app]], modes: [providerModes[provider]], appCheck: true, https: false };
  }
  if (args.length > 1 || (args.length === 1 && mode !== '--graphs-only' && mode !== '--check-apps')) {
    throw new Error(usage);
  }
  return { applications, modes, appCheck: mode === '--check-apps', https: mode !== '--graphs-only' };
}

async function main(args, signal) {
  const run = (command, argv, timeout, capture = false) => runBoundedBuild(command, argv, {
    cwd: root,
    env: { ...process.env, CARGO_BUILD_JOBS: '1' },
    timeout,
    capture,
    signal,
  });
  const plan = planProviderVerification(args);
  console.log(`TLS verification host: ${process.platform}/${process.arch}`);

  for (const { packageFeatures, provider } of plan.modes) {
    for (const app of plan.applications) {
      const graph = await run('cargo', [
        'tree', '--locked', '-p', app, ...packageFeatures,
        '-e', 'normal', '--prefix', 'none', '--format', '{p}|{f}',
      ], 45_000, true);
      verifyProviderGraph(graph, provider);
      console.log(`Normal graph: ${app} uses ${provider}`);
      if (plan.appCheck) {
        // Do not combine both applications or provider configurations in one Cargo invocation.
        await run(process.execPath, [cargoWrapper, 'check', '--locked', '--bin', app === 'tiktools-cli' ? 'tiktools' : app,
          '-p', app, ...packageFeatures], 8 * 60_000);
      }
    }
    if (plan.https) {
      // One process per provider: rustls installs a single process-wide default.
      await run(process.execPath, [cargoWrapper, 'test', '--locked', '-p', 'tiktools-tls',
        '--no-default-features', '--features', provider, '--test', 'crypto-provider',
        '--test', 'verified-https'], 3 * 60_000);
    }
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const controller = new AbortController();
  let signalExitCode;
  const interrupt = (signal, code) => {
    if (controller.signal.aborted) return;
    signalExitCode = code;
    controller.abort(new Error(`interrupted by ${signal}`));
  };
  const onInterrupt = () => interrupt('SIGINT', 130);
  const onTerminate = () => interrupt('SIGTERM', 143);
  process.on('SIGINT', onInterrupt);
  process.on('SIGTERM', onTerminate);
  try {
    await main(process.argv.slice(2), controller.signal);
  } catch (error) {
    console.error(error.message);
    process.exitCode = signalExitCode ?? 1;
  } finally {
    process.off('SIGINT', onInterrupt);
    process.off('SIGTERM', onTerminate);
  }
}
