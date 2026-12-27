import { expect, test } from 'bun:test';
import { runDemoTask, runWebAppTask, type DemoTaskRunner } from '@repo/scripts/lib/site-tasks.ts';

function recorder() {
  const calls: string[][] = [];
  const runner: DemoTaskRunner = {
    bun: '/usr/bin/bun',
    async run(...args) { calls.push(['run', ...args]); },
    async script(file, ...args) { calls.push(['script', file, ...args]); },
    async tool(name, ...args) { calls.push(['tool', name, ...args]); },
  };
  return { calls, runner };
}

test('demo dev starts the demo vite server', async () => {
  const { calls, runner } = recorder();
  await runDemoTask(['dev'], runner);
  expect(calls).toEqual([
    ['tool', 'vite', '--config', 'src/web/demo/vite.config.ts'],
  ]);
});

test('demo build builds the demo bundle', async () => {
  const { calls, runner } = recorder();
  await runDemoTask(['build'], runner);
  expect(calls).toEqual([
    ['tool', 'vite', 'build', '--config', 'src/web/demo/vite.config.ts'],
  ]);
});

test('unknown demo actions and extra arguments are rejected', async () => {
  const { runner } = recorder();
  await expect(runDemoTask(['preview'], runner)).rejects.toThrow('Expected demo dev|build.');
  await expect(runDemoTask(['dev', 'extra'], runner)).rejects.toThrow('takes no extra arguments');
});

test('web-app build uses the real web vite config', async () => {
  const { calls, runner } = recorder();
  await runWebAppTask(['build'], runner);
  expect(calls).toEqual([
    ['tool', 'vite', 'build', '--config', 'src/web/web-app/vite.config.ts'],
  ]);
  await expect(runWebAppTask(['preview'], runner)).rejects.toThrow('Expected web-app dev|build|local.');
});

test('local web launches the disposable stack without accepting external service overrides', async () => {
  const { calls, runner } = recorder();
  await runWebAppTask(['local'], runner);
  expect(calls).toEqual([['script', 'dev/local-web-app.ts']]);
  await expect(runWebAppTask(['local', 'extra'], runner)).rejects.toThrow('takes no extra arguments');
});
