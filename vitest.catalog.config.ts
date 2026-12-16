import { join } from 'node:path';
import { defineConfig, mergeConfig } from 'vitest/config';
import viteConfig from './vite.config.ts';
import { resolvePluginsRepository } from './scripts/lib/external-plugins.ts';

const catalog = await resolvePluginsRepository(import.meta.dirname);
if (!catalog) throw new Error('Set TIKTOOLS_PLUGINS_REPO to run manual catalog checks');

export default mergeConfig(viteConfig, defineConfig({
  resolve: { alias: { '@catalog': join(catalog, 'plugins') } },
  test: { root: process.cwd(), environment: 'happy-dom', include: ['manual/catalog/*.manual.ts'] },
}));
