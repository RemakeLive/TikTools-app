import { siteConfig } from '../lib/site-config.ts';
import { serveStaticFiles } from '../lib/static-server.ts';

// Match the sibling paths and same-origin session storage used by Pages.
await serveStaticFiles({
  root: 'dist/web-e2e',
  base: siteConfig().base,
  port: 4175,
  // Public files only. The opaque plugin frame loads its ES modules with Origin: null.
  // Session and relay requests go to the separate backend on port 4180.
  headers: { 'Access-Control-Allow-Origin': '*' },
  allowedTopLevels: ['demo', 'app'],
});
