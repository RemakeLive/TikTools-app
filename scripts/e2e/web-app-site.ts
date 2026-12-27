import { siteConfig } from '../lib/site-config.ts';
import { serveStaticFiles } from '../lib/static-server.ts';

// Match the sibling paths and same-origin session storage used by Pages.
await serveStaticFiles({
  root: 'dist/web-e2e',
  base: siteConfig().base,
  port: 4175,
  allowedTopLevels: ['demo', 'app'],
});
