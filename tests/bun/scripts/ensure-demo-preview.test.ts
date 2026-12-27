import { expect, test } from 'bun:test';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';

const root = join(import.meta.dir, '../../..');
const script = join(root, 'scripts/ci/ensure-demo-preview.ts');

test('ensure-demo-preview rebuilds when forced and reuses a matching tree', () => {
  const force = spawnSync(process.execPath, [script], {
    cwd: root,
    env: { ...process.env, TIKTOOLS_DEMO_FORCE_BUILD: '1' },
    encoding: 'utf8',
  });
  expect(force.status).toBe(0);

  const reuse = spawnSync(process.execPath, [script], {
    cwd: root,
    env: { ...process.env, TIKTOOLS_DEMO_FORCE_BUILD: undefined },
    encoding: 'utf8',
  });
  expect(reuse.status).toBe(0);
  expect(reuse.stdout).toContain('Reusing fresh dist/demo');
});
