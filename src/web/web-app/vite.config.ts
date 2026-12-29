import { defineConfig, type Plugin } from 'vite';
import vize from '@vizejs/vite-plugin';
import { studioAssets } from '../../../scripts/lib/stage-package.ts';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { siteConfig } from '../../../scripts/lib/site-config.ts';
import { buildProvenance } from '../../../scripts/lib/build-provenance.ts';
import { paypalPaymentLink } from './payment-link.ts';
import { overlayRelayOrigin, webAppCsp, webBackendOrigin } from './origins.ts';

const root = import.meta.dirname;
const repository = resolve(root, '../../..');
const backend = webBackendOrigin(process.env.VITE_TIKTOOLS_WEB_BACKEND || process.env.TIKTOOLS_WEB_BACKEND);
const overlay = overlayRelayOrigin(process.env.VITE_TIKTOOLS_WEB_OVERLAY || process.env.TIKTOOLS_WEB_OVERLAY || backend);

function webAppCspPlugin(): Plugin {
  // Standalone player tabs otherwise probe /favicon.ico outside the protected frame.
  const icon = readFileSync(resolve(root, '../shared/ui/icon/studio-signal.svg')).toString('base64');
  return {
    name: 'web-app-csp',
    transformIndexHtml: {
      order: 'pre',
      handler: html => ({
        tags: [{ tag: 'link', attrs: { rel: 'icon', type: 'image/svg+xml', href: 'data:image/svg+xml;base64,' + icon } }],
        html: html.includes('google-button.ts') ? html : html.includes('overlay-main.ts') || html.includes('plugin-main.ts')
          ? html.replace("connect-src 'none';", html.includes('overlay-main.ts')
            ? `connect-src ${overlay} ${overlay.replace('https://', 'wss://').replace('http://', 'ws://')};`
            : "connect-src 'none';")
          : webAppCsp(html, backend, overlay),
      }),
    },
  };
}

export default defineConfig({
  root,
  base: `${siteConfig().base}app/`,
  plugins: [vize(), webAppCspPlugin(), {
    name: 'stage-studio-dev',
    apply: 'serve',
    config(_, { isPreview }) {
      if (isPreview) return;
      return { publicDir: studioAssets(root) };
    },
    configureServer(server) {
      const assets = siteConfig().base + 'app/studio/assets/';
      server.middlewares.use((request, response, next) => {
        // Only the opaque editor needs anonymous access to its packaged files.
        if (request.url?.startsWith(assets) && !request.url.includes('..')) {
          response.setHeader('Access-Control-Allow-Origin', '*');
        }
        next();
      });
    },
  }, {
    // Bookmarkable sign-in shares the app entry point and its CSP.
    name: 'web-login-entry',
    enforce: 'post',
    generateBundle(_, bundle) {
      const entry = bundle['index.html'];
      if (!entry || entry.type !== 'asset') throw new Error('Missing web app entry');
      this.emitFile({ type: 'asset', fileName: 'login.html', source: entry.source });
    },
  }, {
    name: 'web-app-provenance',
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: '.build-info.json',
        source: JSON.stringify(buildProvenance('web-app')) + '\n',
      });
    },
  }],
  resolve: { tsconfigPaths: true },
  define: {
    'import.meta.env.VITE_STUDIO_PAYPAL_LINK': JSON.stringify(paypalPaymentLink(process.env.VITE_STUDIO_PAYPAL_LINK) ?? ''),
    'import.meta.env.VITE_TIKTOOLS_WEB_BACKEND': JSON.stringify(backend),
    'import.meta.env.VITE_TIKTOOLS_WEB_OVERLAY': JSON.stringify(overlay),
    __VUE_I18N_FULL_INSTALL__: true,
    __VUE_I18N_LEGACY_API__: false,
    __INTLIFY_PROD_DEVTOOLS__: false,
  },
  worker: { format: 'es' },
  build: {
    rollupOptions: {
      input: {
        index: resolve(root, 'index.html'),
        google: resolve(root, 'google.html'),
        overlay: resolve(root, 'overlay.html'),
        plugin: resolve(root, 'plugin.html'),
      },
    },
    outDir: resolve(repository, 'dist/web-app'),
    emptyOutDir: true,
    sourcemap: false,
  },
  preview: { cors: { origin: '*' } },
  server: { host: '127.0.0.1', port: 4175, strictPort: true },
});
