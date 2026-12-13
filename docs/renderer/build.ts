import { resolve } from 'node:path';
import { build, type InlineConfig } from 'vite';
import { vize } from '@vizejs/vite-plugin';
import vue from '@vitejs/plugin-vue';
import { siteConfig } from '../../scripts/lib/site-config.ts';

const docs = resolve(import.meta.dirname, '..');
export const outDir = resolve(docs, '../dist/docs');
const stage = resolve(docs, '../dist/docs-server');
export function config(ssr = false): InlineConfig {
  const control = process.env.DOCS_COMPILER === 'vue';
  return {
    root: docs,
    configFile: false,
    base: siteConfig().base,
    publicDir: 'content/public',
    resolve: {
      dedupe: ['vue'],
      alias: [
        { find: /^vitepress$/, replacement: resolve(docs, 'renderer/context.ts') },
        { find: '@', replacement: resolve(docs, '../src/web') },
      ],
    },
    plugins: [
      control ? vue() : vize({ scanPatterns: ['.vitepress/theme/components/**/*.vue', 'examples/buttons.vue'], ssr }),
    ],
    build: {
      outDir: ssr ? stage : outDir,
      emptyOutDir: true,
      copyPublicDir: !ssr,
      manifest: !ssr,
      ssr: ssr && resolve(docs, 'renderer/server.ts'),
      rolldownOptions: ssr
        ? { output: { entryFileNames: 'server.mjs' } }
        : { input: resolve(docs, 'renderer/client.ts') },
    },
  };
}

export async function bundles() {
  console.time('Vue bundles');
  await build(config(true));
  await build(config());
  console.timeEnd('Vue bundles');
  return import(resolve(stage, 'server.mjs')) as Promise<typeof import('./server.ts')>;
}
