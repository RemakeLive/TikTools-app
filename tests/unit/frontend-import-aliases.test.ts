import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { API } from 'typescript/async';
import { expect, it } from 'vitest';
import docsConfig from '../../docs/.vizepress/config.ts';
import appConfig from '../../vite.config.ts';
import demoConfig from '@demo/vite.config.ts';

const root = resolve(import.meta.dirname, '../..');

it('maps domain aliases consistently without shadowing package imports', async () => {
  const compiler = new API();
  try {
    const parsed = await compiler.parseConfigFile(resolve(root, 'tsconfig.json'));
    expect(parsed.errors).toEqual([]);
    const paths = parsed.options.paths;
    if (!paths) throw new Error('Expected TypeScript import paths');
    expect(paths['@demo/*']).toEqual(['./src/web/demo/*']);
    const aliases = Object.entries(paths).map(([alias, [dir]]) => {
      if (!dir || !alias.endsWith('/*') || !dir.endsWith('/*')) throw new Error(`Expected directory alias: ${alias}`);
      expect(existsSync(resolve(root, dir.slice(0, -2)))).toBe(true);
      return alias.slice(0, -2);
    });
    for (const config of [appConfig, demoConfig, docsConfig.vite]) {
      expect(config?.resolve?.tsconfigPaths).toBe(true);
      expect(config?.resolve?.alias).toBeUndefined();
    }
    for (const manifest of ['package.json', 'docs/package.json']) {
      const { dependencies = {}, devDependencies = {} } = JSON.parse(readFileSync(resolve(root, manifest), 'utf8'));
      for (const name of Object.keys({ ...dependencies, ...devDependencies })) {
        expect(aliases.some((alias) => name === alias || name.startsWith(`${alias}/`)), name).toBe(false);
      }
    }
  } finally {
    await compiler.close();
  }
});
