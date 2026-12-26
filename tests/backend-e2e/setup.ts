import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { resolve } from 'node:path';
import { createServer } from 'vite';
import { repositoryPath } from '../shared/repository-path.ts';
import { manager, Services } from './process.ts';

function buildBackend() {
  const configured = process.env.REMAKE_BACKEND_DIR;
  const paths = configured ? [resolve(configured)] : [
    repositoryPath('../RemakeBackend'), resolve(homedir(), 'Documentos/GitHub/RemakeBackend'),
  ];
  const root = paths.find(path => existsSync(resolve(path, 'minimal/Cargo.toml')));
  if (!root) throw Error('Set REMAKE_BACKEND_DIR to a trusted checkout containing minimal/Cargo.toml.');
  const cwd = resolve(root, 'minimal');
  const target = resolve(cwd, 'target');
  execFileSync('cargo', ['build', '--locked', '--bin', 'minimal-cloud', '--target-dir', target], {
    cwd, stdio: 'inherit',
  });
  return resolve(target, 'debug', process.platform === 'win32' ? 'minimal-cloud.exe' : 'minimal-cloud');
}

export default async function setup() {
  process.env.MANAGER_BACKEND_BINARY = buildBackend();
  const services = new Services();
  let vite: Awaited<ReturnType<typeof createServer>> | undefined;
  const cleanup = async () => {
    try {
      await vite?.close();
    } finally {
      await services.close();
    }
  };
  try {
    const origin = await services.start('bun', ['--no-env-file', manager, '--embed', 'http://localhost:4174']);
    process.env.TIKTOOLS_DEMO_RELAY_ORIGIN = await services.start('bun', [
      '--no-env-file', repositoryPath('tests/backend-e2e/relay.ts'),
    ]);
    process.env.TIKTOOLS_MANAGER_LOOPBACK_PORT = new URL(origin).port;
    vite = await createServer({
      configFile: repositoryPath('src/web/demo/vite.config.ts'),
      server: { host: '127.0.0.1', port: 4174, strictPort: true },
    });
    await vite.listen();
    return cleanup;
  } catch (error) {
    await cleanup();
    throw error;
  }
}
