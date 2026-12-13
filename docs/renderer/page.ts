import { docCopy, docLocales, localizedDocumentPath, type DocLocale } from '../locales.ts';
import { audienceSidebar } from '../.vitepress/navigation.ts';
import { contentRoot, type Article } from '../scripts/content.ts';
import { siteConfig } from '../../scripts/lib/site-config.ts';
import { escape, prepare, route } from './document.ts';
import type { render } from './server.ts';

const { base, url } = siteConfig();
export function navigation() {
  return new Map(
    docLocales.flatMap((locale) =>
      ['user', 'developer'].map(
        (audience) => [locale + '/' + audience, audienceSidebar(contentRoot, locale, audience)] as const,
      ),
    ),
  );
}

export async function page(
  article: Article,
  prepared: ReturnType<typeof prepare>,
  nav: ReturnType<typeof navigation>,
  renderBlock: typeof render,
  assets: string,
  updated: string,
) {
  const path = article.relativePath;
  const locale = article.frontmatter.locale as DocLocale;
  const t = docCopy[locale];
  const home = article.frontmatter.layout === 'page';
  const groups = nav.get(locale + '/' + path.split('/')[1]) ?? [];
  const tail = localizedDocumentPath(route(path))?.tail ?? '';
  const links = groups.flatMap((group) => group.items ?? []);
  const position = links.findIndex((item) => item.link === '/' + route(path));
  const sidebar = groups
    .map(
      (group) => `<section><strong>${escape(group.text!)}</strong>
    ${group.items!.map((item) => `<a href="${base}${item.link!.slice(1)}" ${item === links[position] ? 'aria-current="page"' : ''}>${escape(item.text!)}</a>`).join('')}</section>`,
    )
    .join('');
  const { body, blocks, headings } = prepared;
  for (const placement of ['bar', 'screen'])
    blocks.push({ name: 'SiteLanguageSwitcher', props: { placement }, slots: {} });
  const rendered = await Promise.all(
    blocks.map(
      async (block, i) => `<div class="docs-block" id="block-${i}">${await renderBlock(block, path, locale, i)}</div>`,
    ),
  );
  const content = body.replace(/<!--block-(\d+)-->/g, (_, index) => rendered[Number(index)]!);
  const data = JSON.stringify({ blocks, path }).replaceAll('<', '\\u003c');
  const audiences = `<a href="${base}${locale}/user/">${t.user}</a><a href="${base}${locale}/developer/">${t.developer}</a>`;
  const more = `<a href="${base}${locale}/releases/">${t.releases}</a><a href="${base}demo/?locale=${locale}">${t.demo}</a>`;
  const adjacent = (index: number, label: string) => {
    const item = links[index];
    return item && position >= 0 ? `<a href="${base}${item.link!.slice(1)}">${label} · ${escape(item.text!)}</a>` : '';
  };
  const outline = headings
    .filter((h) => ['h2', 'h3'].includes(h.level))
    .map(
      (h) =>
        `<a class="${h.level}" href="#${escape(h.id)}">${escape(h.title.replaceAll(String.fromCharCode(96), ''))}</a>`,
    )
    .join('');
  const frame = `<div class="reader"><aside class="VPSidebar" id="sidebar">${sidebar}</aside>
    <main class="vp-doc">${content}<footer><a href="https://github.com/RemakeLive/TikTools-app/edit/remake/docs/content/${path}">${t.edit}</a>
    ${updated ? `<span>${t.lastUpdated} ${updated}</span>` : ''}<nav>${adjacent(position - 1, t.previous)}${adjacent(position + 1, t.next)}</nav>
    <a href="#top">${t.top}</a></footer></main><aside class="outline"><strong>${t.outline}</strong>${outline}</aside></div>`;
  return `<!doctype html><html lang="${locale}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
  <title>${escape(String(article.frontmatter.title))} | TikTools</title><meta name="description" content="${escape(t.description)}">
  <link rel="canonical" href="${url}${route(path)}">
  ${[...docLocales, 'x-default'].map((lang) => `<link rel="alternate" hreflang="${lang}" href="${url}${lang === 'x-default' ? 'en' : lang}/${tail}">`).join('')}
  ${assets}</head><body id="top"><a class="skip" href="#content">${t.skip}</a>
  <header class="site-bar"><a class="brand" href="${base}${locale}/">TikTools</a>
  <div class="VPNavBarSearch"><button aria-label="${t.searchLabel}">${t.search}</button></div>
  <nav class="desktop">${audiences}${more}</nav>${rendered.at(-2)}
  <div class="VPNavBarAppearance"><button role="switch" aria-label="${t.theme}" aria-checked="false">◐</button></div>
  ${sidebar ? `<button class="mobile" aria-controls="sidebar" aria-expanded="false">${t.navigation}</button>` : ''}
  <button class="mobile" aria-label="${t.mobileMenu}" aria-controls="mobile-nav" aria-expanded="false">☰</button></header>
  <nav id="mobile-nav" class="VPNavScreen" hidden>${rendered.at(-1)}<div class="VPNavScreenMenuGroup">
  <button aria-controls="audiences" aria-expanded="false">${t.audience}</button><div id="audiences" hidden>${audiences}</div></div>${more}</nav>
  <dialog class="VPLocalSearchBox" aria-label="${t.search}"><input id="localsearch-input" type="search" placeholder="${t.search}" aria-label="${t.searchLabel}">
  <button>${t.closeSearch}</button><div aria-live="polite"></div></dialog>
  <div id="content" tabindex="-1">${home ? content : frame}</div>
  <script type="application/json" id="page-data">${data}</script></body></html>`;
}
