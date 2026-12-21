import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { test } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { runBoundedBuild } from '../../../scripts/lib/bounded-build.mjs';

const cargoWrapper = fileURLToPath(new URL('../../../scripts/build/cargo-with-linker.mjs', import.meta.url));
const fixtureSource = [
  "import { spawn } from 'node:child_process';",
  "import { writeFileSync } from 'node:fs';",
  "if (process.platform !== 'win32') process.on('SIGTERM', () => {});",
  "const child = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'inherit' });",
  "writeFileSync(process.env.TEST_BUILD_PIDS, JSON.stringify([process.pid, child.pid]));",
].join('\n');

async function readPids(path) {
  for (let tries = 0; tries < 100; tries += 1) {
    try {
      return JSON.parse(await readFile(path, 'utf8'));
    } catch (error) {
      if (error.code !== 'ENOENT' && !(error instanceof SyntaxError)) throw error;
      await delay(20);
    }
  }
  throw new Error('test build did not start');
}

function processIsLive(pid) {
  try {
    process.kill(pid, 0);
  } catch (error) {
    if (error.code === 'ESRCH') return false;
    throw error;
  }
  if (process.platform === 'win32') return true;
  const result = spawnSync('ps', ['-p', String(pid), '-o', 'stat='], { encoding: 'utf8' });
  if (result.error) throw result.error;
  return result.status === 0 && !result.stdout.trim().startsWith('Z');
}

async function buildFixture(t) {
  const dir = await mkdtemp(join(tmpdir(), 'tiktools-bounded-build-'));
  const worker = join(dir, 'worker.mjs');
  const pidFile = join(dir, 'pids.json');
  t.after(async () => {
    try {
      const pids = JSON.parse(await readFile(pidFile, 'utf8'));
      for (const pid of pids) {
        if (processIsLive(pid)) process.kill(pid, 'SIGKILL');
      }
    } catch (error) {
      if (error.code !== 'ENOENT' && error.code !== 'ESRCH') throw error;
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
  await writeFile(worker, fixtureSource);
  return {
    dir,
    worker,
    pidFile,
    env: {
      ...process.env,
      PATH: [dir, process.env.PATH].join(delimiter),
      TEST_BUILD_PIDS: pidFile,
      TEST_BUILD_NODE: process.execPath,
      TEST_BUILD_WORKER: worker,
      TIKTOOLS_KACHE: '0',
    },
  };
}

test('preserves the bounded build output and reports ordinary failures', async () => {
  const options = { timeout: 2_000, capture: true };
  assert.equal(await runBoundedBuild(process.execPath, ['-p', '42'], options), '42\n');
  await assert.rejects(runBoundedBuild(process.execPath, ['-e', 'process.exit(17)'], options), /failed: 17/);
});

test('a build timeout stops the real Cargo wrapper and its descendants', { skip: process.platform === 'win32' }, async (t) => {
  const { dir, env, pidFile } = await buildFixture(t);
  await writeFile(join(dir, 'cargo'), '#!/bin/sh\nexec "$TEST_BUILD_NODE" "$TEST_BUILD_WORKER" "$@"\n', { mode: 0o700 });
  const result = runBoundedBuild(process.execPath, [cargoWrapper, 'check'], { env, timeout: 1_250 });
  const rejection = assert.rejects(result, /timed out after 1250 ms; stopped build processes/);
  const pids = await readPids(pidFile);
  await rejection;
  assert.ok(pids.every(Number.isInteger));
  assert.deepEqual(pids.map(processIsLive), [false, false]);
});

test('a native Windows timeout stops the worker and its child', { skip: process.platform !== 'win32' }, async (t) => {
  const { worker, pidFile, env } = await buildFixture(t);
  const timeout = 5_000;
  const result = runBoundedBuild(process.execPath, [worker], { env, timeout });
  const rejection = assert.rejects(result, /timed out after 5000 ms; stopped build processes/);
  const pids = await readPids(pidFile);
  await rejection;
  assert.ok(pids.every(Number.isInteger));
  assert.deepEqual(pids.map(processIsLive), [false, false]);
});

test('cancelling a build waits for its child process to stop', async (t) => {
  const { worker, pidFile, env } = await buildFixture(t);
  const controller = new AbortController();
  const result = runBoundedBuild(process.execPath, [worker], { env, signal: controller.signal, timeout: 3_000 });
  const rejection = assert.rejects(result, /cancelled by test; stopped build processes/);
  const pids = await readPids(pidFile);
  controller.abort(new Error('cancelled by test'));
  await rejection;
  assert.ok(pids.every(Number.isInteger));
  assert.deepEqual(pids.map(processIsLive), [false, false]);
});
