import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { bundles, outDir } from './build.ts';
import { prepare, route, escape, searchRecords } from './document.ts';
import { navigation, page } from './page.ts';
import { readArticles } from '../scripts/content.ts';
import { indexableDocument } from '../scripts/search-policy.ts';
import { docLocales } from '../locales.ts';
import { siteConfig } from '../../scripts/lib/site-config.ts';
import { buildProvenance } from '../../scripts/lib/build-provenance.ts';

async function write(name: string, value: string) {
  const file = resolve(outDir, name);
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, value);
}
const { render } = await bundles();
const manifest = JSON.parse(await readFile(resolve(outDir, '.vite/manifest.json'), 'utf8'));
const entry = manifest['renderer/client.ts'];
const { base, url } = siteConfig();
const assets =
  entry.css.map((file: string) => `<link rel="stylesheet" href="${base}${file}">`).join('') +
  `<script type="module" src="${base}${entry.file}"></script>`;
const info = buildProvenance('docs');
const articles = await readArticles();
const exported = new Set(articles.filter((a) => indexableDocument(a.frontmatter)).map((a) => a.relativePath));
const nav = navigation();
const history = execFileSync('git', ['log', '--format=@%ct', '--name-only', '--relative', '--', 'content'], {
  cwd: resolve(import.meta.dirname, '..'),
  encoding: 'utf8',
  maxBuffer: 16 * 1024 * 1024,
});
const dates = new Map<string, Date>();
let date = new Date(0);
for (const line of history.split('\n')) {
  if (line.startsWith('@')) date = new Date(Number(line.slice(1)) * 1000);
  else if (line && !dates.has(line)) dates.set(line, date);
}
const index = ['# TikTools', info.sourceCommit];
for (const locale of docLocales) {
  const records = [];
  index.push('## ' + locale);
  const pages = articles.filter((article) => article.frontmatter.locale === locale);
  let audience = '';
  for (const article of pages.sort((a, b) =>
    String(a.frontmatter.audience).localeCompare(String(b.frontmatter.audience)),
  )) {
    const path = article.relativePath;
    const prepared = prepare(article, exported);
    const updated =
      dates
        .get('content/' + path)
        ?.toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' }) ?? '';
    await write(path.replace(/\.md$/, '.html'), await page(article, prepared, nav, render, assets, updated));
    if (!exported.has(path)) continue;
    const title = String(article.frontmatter.title);
    if (audience !== article.frontmatter.audience) {
      audience = String(article.frontmatter.audience);
      index.push('### ' + audience);
    }
    index.push(`- [${title}](${url}markdown/${path})`);
    const metadata = `[${title}](${url}${route(path)}) · ${locale} · ${info.sourceCommit}`;
    await write('markdown/' + path, metadata + '\n\n' + prepared.markdown + '\n');
    records.push(...searchRecords(prepared, path, title));
  }
  await write(`search/${locale}.json`, JSON.stringify(records));
}
await write('llms.md', index.join('\n\n') + '\n');
await write('404.html', `<!doctype html><title>404 · TikTools</title><h1>404</h1><a href="${base}">TikTools</a>`);
await write(
  'sitemap.xml',
  `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${articles
    .map((a) => `<url><loc>${escape(url + route(a.relativePath))}</loc></url>`)
    .join('')}</urlset>`,
);
await write('.build-info.json', JSON.stringify(info) + '\n');
console.log(`Generated ${articles.length} pages and ${exported.size} Markdown files.`);
