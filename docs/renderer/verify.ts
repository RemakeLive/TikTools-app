import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { readArticles } from '../scripts/content.ts';
import { indexableDocument } from '../scripts/search-policy.ts';
import { createMarkdownRenderer } from '../scripts/markdown.ts';
import { siteConfig } from '../../scripts/lib/site-config.ts';
import { docLocales } from '../locales.ts';
import { route } from './document.ts';

const root = resolve(import.meta.dirname, '../../dist/docs');
const baseline = process.argv[2];
const read = (file: string) => readFileSync(resolve(root, file), 'utf8');
const articles = await readArticles();
const md = createMarkdownRenderer();
const { url, base } = siteConfig();
const ids = (html: string) => new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]!));
const files = new Map<string, Set<string>>();
const links: { from: string; href: string }[] = [];
const errors: string[] = [];
const index = read('llms.md');
const info = JSON.parse(read('.build-info.json'));
const eligible = new Set<string>();
let anchors = 0;
for (const article of articles) {
  const path = article.relativePath;
  const htmlPath = path.replace(/\.md$/, '.html');
  const html = read(htmlPath);
  const targets = ids(html);
  files.set(htmlPath, targets);
  if (baseline) {
    const previous = readFileSync(resolve(baseline, htmlPath), 'utf8');
    const main = previous.match(/<main\b[^>]*>([\s\S]*?)<\/main>/)?.[1];
    if (!main) throw new Error('Missing baseline main in ' + path);
    for (const match of main.matchAll(/<(?:h[1-6]|a|span|section)\b[^>]*?\sid="([^"]+)"/g)) {
      anchors++;
      if (!targets.has(match[1]!)) errors.push(`${path}: missing baseline target ${match[1]}`);
    }
  }
  const download = 'markdown/' + path;
  const included = indexableDocument(article.frontmatter);
  if (index.includes('](' + url + download + ')') !== included || existsSync(resolve(root, download)) !== included) {
    errors.push(path + ': inconsistent index or download');
  }
  if (!included) continue;
  eligible.add(base + route(path));
  const source = read(download);
  if (!source.includes(info.sourceCommit) || !source.includes(url + route(path)))
    errors.push(path + ': missing provenance');
  const tokens = md.parse(source, {});
  const targetsInExport = new Set<string>();
  for (const token of tokens) {
    if (token.type === 'fence') continue;
    const markup =
      token.children
        ?.filter((child) => child.type !== 'code_inline')
        .map((child) => child.content)
        .join('') ?? token.content;
    if (/<!--@include:|^<<< |<\/?(?:[A-Z]\w+|template)\b/m.test(markup)) errors.push(path + ': unresolved syntax');
    if (token.type === 'html_block' || token.type === 'inline') {
      for (const id of ids(token.content)) targetsInExport.add(id);
    }
    for (const child of token.children ?? []) {
      const href = child.attrGet('href') ?? child.attrGet('src');
      if (typeof href === 'string' && href && child.attrGet('class') !== 'header-anchor') links.push({ from: download, href });
    }
  }
  for (const heading of article.headings) {
    if (!targetsInExport.has(heading.id)) errors.push(path + ': missing export anchor ' + heading.id);
  }
  files.set(download, targetsInExport);
}
for (const locale of docLocales) {
  const rows: { href: string }[] = JSON.parse(read('search/' + locale + '.json'));
  const indexed = new Set(rows.map((row) => row.href.split('#')[0]!));
  for (const path of indexed)
    if (!eligible.has(path) || !path.startsWith(base + locale + '/')) errors.push('Unlisted search result ' + path);
  for (const path of eligible)
    if (path.startsWith(base + locale + '/') && !indexed.has(path)) errors.push('Missing search result ' + path);
  for (const row of rows) links.push({ from: 'search/' + locale + '.json', href: row.href });
}
for (const { from, href } of links) {
  const dest = new URL(href, url + from);
  if (!dest.href.startsWith(url)) continue;
  const file = decodeURIComponent(dest.pathname.slice(base.length)).replace(/(^|\/)$/, '$1index.html');
  if (file === 'demo/index.html') continue;
  if (!files.has(file) && !existsSync(resolve(root, file))) errors.push(from + ': missing ' + href);
  if (dest.hash && !files.get(file)?.has(decodeURIComponent(dest.hash.slice(1))))
    errors.push(from + ': broken fragment ' + href);
}
if (errors.length) throw new Error(errors.length + ' failures\n' + errors.slice(0, 20).join('\n'));
console.log(
  `Checked ${articles.length} pages, ${eligible.size} exports, ${links.length} targets and ${anchors} baseline anchors.`,
);
