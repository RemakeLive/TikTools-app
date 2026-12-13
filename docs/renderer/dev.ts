import { createServer } from 'vite';
import { resolve, relative } from 'node:path';
import { config } from './build.ts';
import { prepare, route, searchRecords } from './document.ts';
import { navigation, page } from './page.ts';
import { contentRoot, readArticles } from '../scripts/content.ts';
import { indexableDocument } from '../scripts/search-policy.ts';
import { siteConfig } from '../../scripts/lib/site-config.ts';
import { docLocales } from '../locales.ts';

const { base } = siteConfig();
async function inventory() {
  const articles = await readArticles();
  const exported = new Set(articles.filter((a) => indexableDocument(a.frontmatter)).map((a) => a.relativePath));
  const routes = new Map(
    articles.flatMap((a) =>
      [route(a.relativePath), a.relativePath.replace(/\.md$/, '.html')].map((key) => [key, a] as const),
    ),
  );
  return { articles, exported, routes, nav: navigation() };
}
let current = inventory();
const options = config();
const server = await createServer({
  ...options,
  plugins: [
    ...(options.plugins ?? []),
    {
      name: 'tiktools-docs',
      configureServer(server) {
        installRoutes(server);
      },
    },
  ],
  appType: 'mpa',
  server: {
    proxy: {
      [base + 'demo']: {
        target: 'http://127.0.0.1:' + (process.env.TIKTOOLS_DEMO_DEV_PORT ?? 4174),
        ws: true,
        changeOrigin: true,
      },
    },
  },
});
server.watcher.add(resolve(contentRoot, '../.generated'));
server.watcher.on('all', (_, file) => {
  if (relative(resolve(contentRoot, '..'), file).match(/^(content|\.generated|examples)[\\/]/)) {
    current = inventory();
    server.ws.send({ type: 'full-reload' });
  }
});
function installRoutes(server: import('vite').ViteDevServer) {
  server.middlewares.use(async (req, res, next) => {
    try {
      const pathname = new URL(req.url ?? '/', 'http://localhost').pathname;
      if (!pathname.startsWith(base)) return next();
      const key = pathname.slice(base.length);
      const { articles, exported, routes, nav } = await current;
      const locale = docLocales.find((code) => key === 'search/' + code + '.json');
      if (locale) {
        const records = articles
          .filter((a) => a.frontmatter.locale === locale && exported.has(a.relativePath))
          .flatMap((a) => searchRecords(prepare(a, exported), a.relativePath, String(a.frontmatter.title)));
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify(records));
        return;
      }
      const article = routes.get(key);
      if (!article) return next();
      const { render } = await server.ssrLoadModule('/renderer/server.ts');
      const assets = `<script type="module" src="/renderer/client.ts"></script>`;
      const html = await page(article, prepare(article, exported), nav, render, assets, '');
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.end(await server.transformIndexHtml(base + key, html));
    } catch (error) {
      next(error);
    }
  });
}
await server.listen();
server.printUrls();
