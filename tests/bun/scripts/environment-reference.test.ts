import { expect, test } from 'bun:test';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dir, '../../..');
const internal = /^TIKTOOLS_(?:BENCH_|TEST_|CI_|REF$|WINDOWS_FORGE_EXE$|STAGED_UI$|PLUGIN_SDK_DIR$)/;

test('script environment switches have an audience and purpose in the contributor reference', () => {
  const guide = readFileSync(resolve(root, 'CONTRIBUTING.md'), 'utf8').split('## Environment reference')[1];
  if (!guide) throw new Error('Missing environment reference');
  const files = execFileSync('git', ['ls-files', '-z', 'scripts'], { cwd: root, encoding: 'utf8' });
  const missing = new Set<string>();
  for (const path of files.split('\0')) {
    if (!/\.(?:ts|mjs|js|sh|py|ps1)$/.test(path)) continue;
    const source = readFileSync(resolve(root, path), 'utf8');
    for (const key of source.match(/\bTIKTOOLS_[A-Z][A-Z0-9_]*\b/g) ?? []) {
      if (!internal.test(key) && !guide.includes('`' + key + '`')) missing.add(key);
    }
  }
  expect([...missing].sort()).toEqual([]);
});
