/** Rebuild dist/demo when missing or stale relative to the current tree. */
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { buildProvenance } from '../lib/build-provenance.ts';

const root = resolve(import.meta.dirname, '../..');
const infoPath = resolve(root, 'dist/demo/.build-info.json');
const indexPath = resolve(root, 'dist/demo/index.html');

function fresh(): boolean {
  if (process.env.TIKTOOLS_DEMO_FORCE_BUILD === '1') return false;
  try {
    const info = JSON.parse(readFileSync(infoPath, 'utf8')) as {
      version?: number;
      kind?: string;
      sourceCommit?: string;
      dirty?: boolean;
      base?: string;
    };
    const expected = buildProvenance('demo');
    readFileSync(indexPath);
    // Dirty trees share one HEAD commit across successive edits, so a dirty
    // provenance bit cannot distinguish builds. Only reuse clean trees.
    return info.version === 1
      && info.kind === 'demo'
      && info.sourceCommit === expected.sourceCommit
      && info.base === expected.base
      && info.dirty === false
      && expected.dirty === false;
  } catch {
    return false;
  }
}

if (fresh()) {
  console.log('Reusing fresh dist/demo for Playwright preview.');
  process.exit(0);
}

const result = spawnSync(process.execPath, ['scripts/task.ts', 'demo', 'build'], {
  cwd: root,
  stdio: 'inherit',
});
process.exit(result.status === null ? 1 : result.status);
