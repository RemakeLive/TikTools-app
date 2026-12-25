import { pluginCompiler } from '../lib/standalone-tools.ts';
import { repositoryRoot } from './dev-plugins';
import { developmentPluginRoot, runInherited, spawnOwned } from '../lib/dev-orchestrator.ts';

// Packaged-asset startup path: builds dist/web, serves it through the
// tiktools://app custom protocol, and launches the desktop host without
// TIKTOOLS_DEV_URL. Use this to validate release-like frontend loading;
// normal development (`bun run start`) uses the Vite dev server instead.
await runInherited([process.execPath, 'scripts/task.ts', 'frontend-build'], { cwd: repositoryRoot });

if (!process.env.TIKTOOLS_BUNDLED_PROVIDERS_DIR) {
  await runInherited([process.execPath, 'scripts/release/stage-bundled-providers.ts'], { cwd: repositoryRoot });
}
const stagedPluginRoot = await developmentPluginRoot();

const environment: NodeJS.ProcessEnv = { ...process.env, TIKTOOLS_TOOLCHAIN_BIN: await pluginCompiler() };
if (stagedPluginRoot) {
  environment.TIKTOOLS_DEV_PLUGINS_DIR = stagedPluginRoot;
}

const host = spawnOwned(['node', 'scripts/build/cargo-with-linker.mjs', 'run', '-p', 'tiktools-desktop'], {
  cwd: repositoryRoot,
  env: environment,
});

process.exitCode = await host.exited;
