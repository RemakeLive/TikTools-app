import { expect, test } from 'bun:test';
import { deepImportOffsets } from '@repo/scripts/lib/import-aliases.ts';

test('rejects module specifiers with four or more parent directories', () => {
  const path = '../'.repeat(4) + 'src/module.ts';
  const imports = [
    `import { item } from '${path}';`,
    `export * from '${path}';`,
    `import('${path}');`,
    `require.resolve('${path}');`,
    `vi.mock('${path}');`,
    `import.meta.resolve('${path}');`,
    `import.meta.glob<string>(['./local/*.ts', '!${path}', '${path}']);`,
  ].join('\n');

  const lines = deepImportOffsets(imports).map(offset => imports.slice(0, offset).split('\n').length);
  expect(lines).toEqual([1, 2, 3, 4, 5, 6, 7, 7]);
});

test('leaves short imports, aliases and filesystem paths alone', () => {
  const short = '../'.repeat(3) + 'src/module.ts';
  const long = '../'.repeat(4) + 'file.json';
  const source = [
    `import '${short}';`,
    "import '@repo/src/module.ts';",
    "import.meta.glob('@repo/src/web/demo/examples/*.vue');",
    `resolve(import.meta.dirname, '${long}');`,
  ].join('\n');

  expect(deepImportOffsets(source)).toEqual([]);
});
