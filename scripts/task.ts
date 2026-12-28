import { mkdtemp, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { checkViteDependencies } from './lib/dev-launch.ts';
import { ProcessCancelled, createProcessRunner, exitCodeForSignal, forwardTerminationSignals } from './lib/process-runner.ts';
import { fastSuiteCommands, runTargetedTests } from './lib/test-runner.ts';
import { runDemoTask, runWebAppTask } from './lib/site-tasks.ts';
import { getTask, listTasks, registerPluginTasks } from './lib/task-registry.ts';

const root = join(import.meta.dir, '..');
const bun = process.execPath;
const isWindows = process.platform === 'win32';

const USAGE =
  'Usage: bun scripts/task.ts <start|dev|build|lint|ci|test> [options]\n' +
  'Public scripts (package.json): start (desktop dev), dev (headless dev), build, lint, ci, test.\n' +
  'Targeted tests: `test` (fast units), `test rust <crate> [filter] [--features <list>]`,\n' +
  '`test web [filter] [--watch|--changed]`, `test bun <area> [filter]`,\n' +
  '`test plugin <name> [filter]`, `test e2e [filter]`, `test --changed`.\n' +
  'Internal steps used by CI and guides: frontend-lint, frontend-typecheck:vize, frontend-test, frontend-build,\n' +
  'rust-lint, rust <cargo args>, rust-forge <build|test|run|check|clippy>, rust-test-sharded, pairing:check, utility-css, utility-css:check, plugins <args>, plugin-tour-testbed [--build] [--port=N], plugin-ui-lab [--mode=both|iframe|integrated] [--headed], tasks, plugin:<id>:<command>, e2e [args], package, cli [args],\n' +
  'version [check|bump <v>], release [cut <v>|watch [run-id]], contracts [args], serve [args], packaged, prepare-plugins, sync-web [target-web-directory].\n' +
  'Demo tasks: demo dev|build. Real web app: web-app dev|build|local. Documentation lives in RemakeLive/remakelive-studio-site.';

// Every spawned child is tracked by the shared runner so SIGINT/SIGTERM stop
// the whole launcher tree (Vite, the desktop host, cargo) instead of orphaning
// it, and no further command starts once cancelled. Only this entry point
// registers the signal handlers; imported helpers never do.
const runner = createProcessRunner({ cwd: root });
forwardTerminationSignals(runner);

const run = (...cmd: string[]): Promise<void> => runner.run(cmd);

const script = (name: string, ...args: string[]) => run(bun, `scripts/${name}`, ...args);
// On Android `bun x --no-install <tool>` does not launch the binary (bun
// cannot resolve .bin shims there). Call the tool's JS entry point with the
// host Node runtime instead, which works on Termux.
const tool = (name: string, ...args: string[]) => {
  if (process.platform === 'android') {
    return run(process.execPath, join(root, 'node_modules', name, 'bin', `${name}.js`), ...args);
  }
  return run(bun, 'x', '--no-install', name, ...args);
};
const cargo = (...args: string[]) => run(bun, 'scripts/build/cargo-with-linker.mjs', ...args);

function needNoArgs(command: string, args: string[]): void {
  if (args.length > 0) {
    throw new Error(
      `\`bun scripts/task.ts ${command}\` takes no arguments (got: ${args.join(' ')}).\n${USAGE}`,
    );
  }
}

async function assertFile(relative: string, hint: string): Promise<void> {
  const exists = await stat(join(root, relative)).then(
    (info) => info.isFile(),
    () => false,
  );
  if (!exists) throw new Error(`expected artifact missing: ${relative} — ${hint}`);
}

async function utilityCss(check = false): Promise<void> {
  await script('build/generate-utility-css.ts', ...(check ? ['--check'] : []));
}

async function frontendLint(checkUpstreamUrls = true): Promise<void> {
  if (checkUpstreamUrls) await script('ci/audit-upstream-urls.ts');
  await script('ci/lint-custom.ts');
  // TypeScript 7.1 through Vize is the primary typecheck gate.
  await frontendTypecheckVize();
}


// Native typecheck through the Vize content mapper. See AGENTS.md for parity checks.
async function frontendTypecheckVize(): Promise<void> {
  const binary = join(root, 'node_modules', 'typescript', 'bin', 'tsc');
  if (!(await Bun.file(binary).exists()))
    throw new Error('typescript is not installed; run `bun install` first');
  await run(process.execPath, binary, '--runExternalCode', '--noEmit', '-p', 'tsconfig.json');
}

async function rustLint(): Promise<void> {
  await cargo('fmt', '--all', '--', '--check');
  await cargo('clippy', '--workspace', '--all-targets', '--all-features', '--locked', '--', '-D', 'warnings');
}

async function tests(): Promise<void> {
  // Run the same suites as `bun run test` separately so an unmatched
  // pattern fails loudly instead of hiding behind a sibling suite that
  // still matches.
  // Plugin packages live in the external plugins-example-tiktools
  // repository and run their own suites there.
  // Browser specs (tests/e2e) need
  // built assets and Playwright browsers; run them explicitly with
  // `bun scripts/task.ts e2e ...` after `bun run build`.
  for (const cmd of fastSuiteCommands({ bun })) await run(...cmd);
}

/** Sandbox control API verification (mirrors the CI rust job): builds the
 * CLI and runs `api verify --sandbox` against an isolated runtime. */
async function controlApiVerify(): Promise<void> {
  await cargo('build', '-p', 'tiktools-cli', '--locked');
  // The debug CLI is what developers and CI verify against; the release
  // desktop binary is asserted separately in build().
  const cli = isWindows ? 'target/debug/tiktools.exe' : 'target/debug/tiktools';
  await assertFile(cli, 'rebuild the CLI first');
  await run(join(root, cli), 'api', 'verify', '--sandbox');
}

/**
 * The adapter's pairing page is a committed static build embedded with
 * `include_str!`; `src/pairing` is its only source.
 */
async function pairingPage(...args: string[]): Promise<void> {
  await tool('vite', 'build', '--config', 'src/pairing/vite.config.ts', ...args);
}

async function checkPairingPage(): Promise<void> {
  // Compare entire trees so a new chunk fails too. Never overwrite local edits.
  const output = await mkdtemp(join(tmpdir(), 'tiktools-pairing-'));
  try {
    await pairingPage('--outDir', output);
    await run('git', 'diff', '--no-index', '--exit-code', '--', 'crates/tiktools-cli/src/web/generated', output);
  } finally {
    await rm(output, { recursive: true, force: true });
  }
}

async function build(): Promise<void> {
  await utilityCss();
  await pairingPage();
  await tool('vite', 'build');
  await assertFile('dist/web/index.html', 'run `bun run build` again');
  // Plugins are not part of the application build: they live in the
  // external plugins-example-tiktools repository and install separately.
  await cargo('build', '-p', 'tiktools-desktop', '--release', '--locked');
  const desktopBinary = isWindows ? 'target/release/tiktools-desktop.exe' : 'target/release/tiktools-desktop';
  await assertFile(desktopBinary, 'rebuild the desktop release binary first');
  // The release host reads <executable directory>/web, never dist/web. Copy a
  // complete, fresh bundle next to the binary so running it directly cannot
  // mix a new JS chunk with CSS left over from an older build.
  await script('build/sync-web-assets.ts');
  if (isWindows) {
    await run(bun, 'scripts/release/check-windows-pe.ts', 'target/release/tiktools-desktop.exe');
  }
}

async function ci(): Promise<void> {
  await checkPairingPage();
  await utilityCss(true);
  await script('build/generate-contracts.ts', '--check');
  await script('ci/check-tiktok-signer-revision.ts');
  await frontendLint();
  await rustLint();
  await tests();
  await cargo('test', '--workspace', '--locked', '--', '--test-threads=1');
  await cargo('test', '-p', 'tiktools-cli', '--features', 'local-web', '--locked');
  await controlApiVerify();
  // MSRV and the Windows GUI-subsystem checks stay platform/toolchain
  // specific: they run in the dedicated CI jobs, not in the local gate.
  await build();
}

async function versionCommand(args: string[]): Promise<void> {
  if (args.length === 0 || args[0] === 'check') {
    if (args.length > 1) throw new Error(`\`version check\` takes no arguments.\n${USAGE}`);
    await script('release/check-version.ts');
  } else if (args[0] === 'bump') {
    await script('release/bump-version.ts', ...args.slice(1));
  } else {
    throw new Error(`unknown version subcommand: ${args[0]} (expected check or bump).\n${USAGE}`);
  }
}

const [command, ...args] = process.argv.slice(2);
try {
  switch (command) {
    case 'demo':
      await runDemoTask(args, { run, script, tool, bun });
      break;
    case 'web-app':
      await runWebAppTask(args, { run, script, tool, bun });
      break;
    case 'start':
      needNoArgs('start', args);
      checkViteDependencies(root);
      await script('dev/start-dev.ts');
      break;
    case 'dev':
      needNoArgs('dev', args);
      checkViteDependencies(root);
      await script('dev/start-web-dev.ts');
      break;
    case 'build':
      needNoArgs('build', args);
      await build();
      break;
    case 'lint':
      needNoArgs('lint', args);
      await frontendLint();
      await rustLint();
      break;
    case 'ci':
      needNoArgs('ci', args);
      await ci();
      break;
    case 'test':
      await runTargetedTests(args, { root, runner });
      break;
    case 'pairing:check':
      needNoArgs('pairing:check', args);
      await checkPairingPage();
      break;
    case 'utility-css':
      needNoArgs('utility-css', args);
      await utilityCss();
      break;
    case 'utility-css:check':
      needNoArgs('utility-css:check', args);
      await utilityCss(true);
      break;
    case 'frontend-lint':
      needNoArgs('frontend-lint', args);
      await frontendLint();
      break;
    case 'frontend-lint-after-ci-selector':
      needNoArgs('frontend-lint-after-ci-selector', args);
      if (process.env.GITHUB_ACTIONS !== 'true') {
        throw new Error('Only the GitHub frontend job following the required selector can omit its duplicate URL audit.');
      }
      await frontendLint(false);
      break;
    case 'frontend-test':
      needNoArgs('frontend-test', args);
      await tests();
      break;
    case 'frontend-build':
      await tool('vite', 'build', ...args);
      break;
    case 'frontend-typecheck:vize':
      needNoArgs('frontend-typecheck:vize', args);
      await frontendTypecheckVize();
      break;
    case 'frontend-typecheck:full':
      needNoArgs('frontend-typecheck:full', args);
      await frontendTypecheckVize();
      break;
    case 'rust-lint':
      needNoArgs('rust-lint', args);
      await rustLint();
      break;
    case 'rust':
      if (!args.length) throw new Error(`\`bun scripts/task.ts rust\` needs cargo arguments.\n${USAGE}`);
      await cargo(...args);
      break;
    case 'rust-forge':
      await cargo('--forge', ...args);
      break;
    case 'cli': {
      // Transparent passthrough to the debug control CLI (`bun run tiktools ...`).
      // Builds it only when missing: a cargo freshness check costs minutes on
      // this workspace even when nothing changed, so after editing Rust crates
      // rebuild explicitly with `bun scripts/task.ts rust build -p tiktools-cli`.
      const cliBinary = join(root, isWindows ? 'target/debug/tiktools.exe' : 'target/debug/tiktools');
      const built = await stat(cliBinary).then(
        (info) => info.isFile(),
        () => false,
      );
      if (!built) {
        console.error('target/debug/tiktools is missing; building it once now.');
        await cargo('build', '-p', 'tiktools-cli', '--locked');
      }
      // Exit codes are propagated exactly (host_unavailable is 3, ...), which
      // the shared runner cannot express; CLI calls are short-lived, so child
      // tracking adds nothing here.
      const cliArgs = args[0] === '--' ? args.slice(1) : args;
      const child = Bun.spawn([cliBinary, ...cliArgs], {
        cwd: root,
        stdin: 'inherit',
        stdout: 'inherit',
        stderr: 'inherit',
      });
      process.exitCode = (await child.exited) ?? 1;
      break;
    }
    case 'rust-test-sharded':
      needNoArgs('rust-test-sharded', args);
      await script('ci/rust-test-sharded.ts');
      break;
    case 'plugins':
      await script('build/build-plugin.ts', ...args);
      break;
    case 'plugin-ui-lab':
      await script('tools/plugin-ui-lab.ts', ...args);
      break;
    case 'plugin-tour-testbed':
      await script('tools/plugin-tour-testbed.ts', ...args);
      break;
    case 'remote-plugin':
      // Deprecated: remote control is an installable plugin now. Its commands
      // come from the manifest via `plugin:<id>:<command>` tasks below.
      console.error('`remote-plugin` is deprecated; use `bun scripts/task.ts plugin:remote-control:test` or `plugins --plugin remote-control`.');
      process.exitCode = 2;
      break;
    case 'e2e':
      await tool('playwright', ...args.length ? args : ['test']);
      break;
    case 'package':
      needNoArgs('package', args);
      await script('release/package-release.ts');
      break;
    case 'version':
      await versionCommand(args);
      break;
    case 'release':
      if (args[0] === 'watch') {
        await script('release/release-watch.ts', ...args.slice(1));
      } else if (args[0] === 'cut') {
        await script('release/release-cut.ts', ...args.slice(1));
      } else {
        throw new Error(`unknown release subcommand: ${args[0] ?? '(none)'} (expected cut or watch).\n${USAGE}`);
      }
      break;
    case 'contracts':
      await script('build/generate-contracts.ts', ...args);
      break;
    case 'serve':
      await tool('vite', '--host', '127.0.0.1', ...args);
      break;
    case 'packaged':
      needNoArgs('packaged', args);
      await script('dev/start-packaged.ts');
      break;
    case 'prepare-plugins':
      needNoArgs('prepare-plugins', args);
      await (await import('./dev/dev-plugins.ts')).prepareDevelopmentPlugins();
      break;
    case 'sync-web':
      if (args.length > 1) throw new Error('`sync-web` takes at most one target directory');
      await script('build/sync-web-assets.ts', ...args);
      break;
    default: {
      // Plugin-contributed tasks are registered from installed manifests and
      // never require editing this file (e.g. `plugin:remote-control:test`).
      registerPluginTasks();
      if (command === 'tasks') {
        for (const task of listTasks()) console.log(`${task.id}\t${task.description}`);
        break;
      }
      const contributed = getTask(command);
      if (contributed) {
        await contributed.run(args);
        break;
      }
      console.error(command ? `Unknown command: ${command}\n${USAGE}` : USAGE);
      process.exitCode = 2;
    }
  }
} catch (error) {
  if (error instanceof ProcessCancelled) {
    // Cancelled by SIGINT/SIGTERM: keep the conventional 130/143 exit code.
    process.exitCode = error.exitCode;
  } else {
    console.error(`task ${command ?? '(none)'} failed: ${error instanceof Error ? error.message : error}`);
    process.exitCode = 1;
  }
}
if (runner.cancelledBy && !process.exitCode) process.exitCode = exitCodeForSignal(runner.cancelledBy);
