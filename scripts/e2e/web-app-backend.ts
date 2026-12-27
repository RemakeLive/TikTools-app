/** Real hosted-mode RemakeBackend on loopback, with a disposable user and store. */
import { execFileSync } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { Services } from '../../tests/backend-e2e/process.ts';

export default async function setup() {
  const root = process.env.REMAKE_BACKEND_DIR ?? resolve(homedir(), 'Documentos/GitHub/RemakeBackend');
  const cwd = resolve(root, 'minimal');
  const target = resolve(cwd, 'target');
  execFileSync('cargo', [
    'build', '--locked', '--no-default-features', '--features', 'hosted', '--target-dir', target,
  ], { cwd, stdio: 'inherit' });
  const binary = resolve(target, 'debug', process.platform === 'win32' ? 'minimal-cloud.exe' : 'minimal-cloud');
  const directory = await mkdtemp(join(tmpdir(), 'tiktools-web-'));
  const store = join(directory, 'store');
  const services = new Services();
  const close = async () => {
    await services.close();
    await rm(directory, { recursive: true, force: true });
  };
  try {
    const config = JSON.parse(execFileSync(binary, ['config', 'hosted'], { encoding: 'utf8' }));
    const credentials = { email: 'creator@example.test', password: 'web-test-password' };
    execFileSync(binary, ['init', store, 'hosted'], { input: JSON.stringify(config) });
    execFileSync(binary, ['user-add', store], { input: JSON.stringify({ config, credentials }) });
    const address = await services.start(binary, ['serve', store], {
      ...config, port: 4180, web_dev: true, allow_registration: true,
    });
    if (address !== 'http://127.0.0.1:4180') throw Error('Unexpected web test endpoint');
    return close;
  } catch (error) {
    await close();
    throw error;
  }
}
