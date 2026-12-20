import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import ts from 'typescript';
import { expect, it } from 'vitest';
import docsConfig from '../../docs/.vizepress/config.ts';
import appConfig from '../../vite.config.ts';
import demoConfig from '../../vite.demo.config.ts';

const root = resolve(import.meta.dirname, '../..');

it('maps domain aliases consistently without shadowing package imports', () => {
  const config = ts.readConfigFile(resolve(root, 'tsconfig.json'), ts.sys.readFile);
  expect(config.error).toBeUndefined();
  const parsed = ts.parseJsonConfigFileContent(config.config, ts.sys, root, undefined, resolve(root, 'tsconfig.json'));
  expect(parsed.errors).toEqual([]);
  const paths = parsed.options.paths;
  if (!paths) throw new Error('Expected TypeScript import paths');
  const expected = Object.fromEntries(
    Object.entries(paths).map(([alias, [dir]]) => {
      if (!dir || !alias.endsWith('/*') || !dir.endsWith('/*')) throw new Error(`Expected directory alias: ${alias}`);
      return [alias.slice(0, -2), resolve(root, dir.slice(0, -2))];
    }),
  );
  expect(appConfig.resolve?.alias).toEqual(expected);
  expect(demoConfig.resolve?.alias).toEqual(expected);
  expect(docsConfig.vite?.resolve?.alias).toEqual(expected);
  for (const manifest of ['package.json', 'docs/package.json']) {
    const { dependencies = {}, devDependencies = {} } = JSON.parse(readFileSync(resolve(root, manifest), 'utf8'));
    for (const name of Object.keys({ ...dependencies, ...devDependencies })) {
      expect(Object.keys(expected).some((alias) => name === alias || name.startsWith(`${alias}/`)), name).toBe(false);
    }
  }
});
