import { expect, test } from 'bun:test';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';

const root = join(import.meta.dir, '../../..');
const script = join(root, 'scripts/ci/ensure-demo-preview.ts');

function run(env: NodeJS.ProcessEnv = {}) {
  return spawnSync(process.execPath, [script], {
    cwd: root,
    env: { ...process.env, ...env },
    encoding: 'utf8',
  });
}

test('ensure-demo-preview rebuilds when forced and reuses only a clean matching tree', () => {
  const dirty = spawnSync('git', ['status', '--porcelain', '--', '.'], {
    cwd: root,
    encoding: 'utf8',
  });
  expect(dirty.status).toBe(0);
  const treeDirty = dirty.stdout.trim() !== '';

  const force = run({ TIKTOOLS_DEMO_FORCE_BUILD: '1' });
  expect(force.status).toBe(0);

  const second = run({ TIKTOOLS_DEMO_FORCE_BUILD: undefined });
  expect(second.status).toBe(0);
  if (treeDirty) {
    expect(second.stdout).not.toContain('Reusing fresh dist/demo');
  } else {
    expect(second.stdout).toContain('Reusing fresh dist/demo');
  }
}, { timeout: 60_000 });
