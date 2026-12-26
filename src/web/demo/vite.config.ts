import { defineConfig, type Plugin } from 'vite';
import vize from '@vizejs/vite-plugin';
import { resolve } from 'node:path';
import { stagePackage } from '../../../scripts/lib/stage-package.ts';
import { managerAssets, managerLoopbackOrigin } from '../../../scripts/lib/manager-assets.ts';
import { siteConfig } from '../../../scripts/lib/site-config.ts';
import { buildProvenance } from '../../../scripts/lib/build-provenance.ts';
import { relayCsp, relayOrigin } from './runtime/relay-origin.ts';

const relay = relayOrigin(process.env.TIKTOOLS_DEMO_RELAY_ORIGIN);
const root = import.meta.dirname;
const repository = resolve(root, '../../..');

/** The published demo makes no relay requests. Vite's dev client needs its same-port HMR socket. */
function developmentHmrCsp(): Plugin {
  return {
    name: 'demo-development-hmr-csp',
    apply: 'serve',
    transformIndexHtml(html) {
      if (html.includes('render-template.ts')) return html;
      if (!html.includes('connect-src ')) throw new Error('Demo CSP is missing connect-src.');
      const origin = managerLoopbackOrigin();
      const policy = html.replace("connect-src 'none';", 'connect-src ;');
      const development = policy.replace('connect-src ', 'connect-src ws://127.0.0.1:4174 ws://localhost:4174 ');
      // Firefox checks the Studio's local JSON and HTML downloads against frame-src.
      return origin ? development.replace("frame-src 'self' blob:;", `frame-src 'self' blob: ${origin}/index.html;`) : development;
    },
  };
}

export default defineConfig({
  root, base: `${siteConfig().base}demo/`, plugins: [vize(), stagePackage(root), managerAssets(repository), {
    name: 'demo-relay-csp',
    transformIndexHtml: { order: 'pre', handler: html => html.includes('render-template.ts') ? html : relayCsp(html, relay) },
  }, developmentHmrCsp(), { name: 'demo-provenance', generateBundle() { this.emitFile({ type: 'asset', fileName: '.build-info.json', source: JSON.stringify(buildProvenance('demo')) + '\n' }); } }],
  resolve: { tsconfigPaths: true },
  define: { 'import.meta.env.VITE_TIKTOOLS_DEMO_RELAY': JSON.stringify(relay), 'import.meta.env.VITE_TIKTOOLS_PUBLIC_UI_KIT': JSON.stringify('1'), __VUE_I18N_FULL_INSTALL__: true, __VUE_I18N_LEGACY_API__: false, __INTLIFY_PROD_DEVTOOLS__: false },
  optimizeDeps: { exclude: ['@vizejs/wasm', '@windrust/wasm'] },
  build: { rolldownOptions: { input: { index: resolve(root, 'index.html'), stage: resolve(root, 'stage.html') } }, outDir: resolve(repository, 'dist/demo'), emptyOutDir: true, sourcemap: false },
  // Preview serves only the public build. Opaque embeds fetch its modules and fonts anonymously.
  preview: { cors: { origin: '*' } },
  // The docs proxy has its own port. Keep HMR on the demo socket allowed by its dev CSP.
  server: { host: '127.0.0.1', port: 4174, strictPort: true, hmr: { host: '127.0.0.1', clientPort: 4174 } },
});
