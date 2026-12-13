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
function inventory(articles: Awaited<ReturnType<typeof readArticles>>, nav = navigation()) {
  const exported = new Set(articles.filter((a) => indexableDocument(a.frontmatter)).map((a) => a.relativePath));
  const routes = new Map(
    articles.flatMap((a) =>
      [route(a.relativePath), a.relativePath.replace(/\.md$/, '.html')].map((key) => [key, a] as const),
    ),
  );
  return { articles, exported, routes, nav };
}
let current = inventory(await readArticles());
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
// Publish one complete snapshot per edit. Queue bursts so a slower read
// cannot replace a newer navigation or search snapshot.
let pending = Promise.resolve();
server.watcher.on('all', (event, file) => {
  const path = relative(resolve(contentRoot, '..'), file).replaceAll('\\', '/');
  if (!/^(content|\.generated|examples)\//.test(path)) return;
  pending = pending
    .then(async () => {
      if (path.startsWith('content/') && file.endsWith('.md')) {
        const previous = current.articles.find((article) => article.path === file);
        if (event === 'change' && previous) {
          const [updated] = await readArticles([file]);
          if (!updated) throw new Error('Unable to read ' + file);
          const sameMetadata = JSON.stringify(previous.frontmatter) === JSON.stringify(updated.frontmatter);
          current = inventory(
            current.articles.map((article) => (article === previous ? updated : article)),
            sameMetadata ? current.nav : navigation(),
          );
        } else {
          current = inventory(await readArticles());
        }
      }
      server.ws.send({ type: 'full-reload' });
    })
    .catch((error) => {
      server.config.logger.error(String(error));
      server.ws.send({ type: 'error', err: { message: String(error), stack: error.stack ?? '' } });
    });
});
function installRoutes(server: import('vite').ViteDevServer) {
  server.middlewares.use(async (req, res, next) => {
    try {
      const pathname = new URL(req.url ?? '/', 'http://localhost').pathname;
      if (!pathname.startsWith(base)) return next();
      const key = pathname.slice(base.length);
      await pending;
      const { articles, exported, routes, nav } = current;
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
