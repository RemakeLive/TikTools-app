import { readFileSync, realpathSync } from 'node:fs';
import { dirname, resolve, sep } from 'node:path';
import { parseFragment } from 'parse5';
import highlight from 'highlight.js/lib/common';
import { createMarkdownRenderer } from '../scripts/markdown.ts';
import { contentRoot, type Article } from '../scripts/content.ts';
import type { Block } from './blocks.ts';
import snapshot from '../experience/releases.json' with { type: 'json' };
import { siteConfig } from '../../scripts/lib/site-config.ts';

const site = siteConfig();
const md = createMarkdownRenderer();
md.options.highlight = (code, language, attrs) => {
  if (attrs?.includes('contract-schema') || !highlight.getLanguage(language)) return '';
  return highlight.highlight(code, { language }).value;
};
export const escape = md.utils.escapeHtml;
export const route = (path: string) => path.replace(/index\.md$/, '').replace(/\.md$/, '.html');

function outsideFences(source: string, transform: (line: string) => string) {
  let marker = '';
  return source
    .split('\n')
    .map((line) => {
      if (marker) {
        if (line.trim().startsWith(marker) && !line.trim().slice(marker.length).trim()) marker = '';
        return line;
      }
      const opening = /^ {0,3}(`{3,}|~{3,})/.exec(line);
      if (opening) marker = opening[1]!;
      return marker ? line : transform(line);
    })
    .join('\n');
}

function expand(source: string, path: string, stack: string[] = []): string {
  return outsideFences(source, (line) => {
    const include = /^<!--@include:\s*(.*?)\s*-->$/.exec(line);
    const example = /^<<<\s+(.+)$/.exec(line);
    const target = include?.[1] ?? example?.[1];
    if (!target) return line;
    const file = realpathSync(resolve(dirname(path), target));
    const root = resolve(contentRoot, '..', example ? 'examples' : '.generated');
    if (!file.startsWith(root + sep) || stack.includes(file)) throw new Error(`${path}: invalid include ${file}`);
    const value = readFileSync(file, 'utf8');
    if (example) return '```vue\n' + value.trimEnd() + '\n```';
    return expand(value, file, [...stack, file]);
  });
}

function parseBlock(name: string, attributes: string, content: string): Block {
  const block: Block = { name, props: {}, slots: {} };
  for (const match of attributes.matchAll(/(:?[\w-]+)(?:="([^"]*)")?/g)) {
    const key = match[1]!;
    if (key.startsWith(':')) {
      if (!Number.isFinite(Number(match[2]))) throw new Error('Unsupported binding ' + key);
      block.props[key.slice(1)] = Number(match[2]);
    } else block.props[key] = match[2] ?? true;
  }
  function addSlot(key: string, html: string) {
    const trimmed = html.trim();
    block.slots[key] = { html: trimmed, count: parseFragment(trimmed).childNodes.length };
  }
  for (const match of content.matchAll(/<template data-slot="(\w+)">([\s\S]*?)<\/template>/g)) {
    addSlot(match[1]!, match[2]!);
  }
  if (content.trim() && !Object.keys(block.slots).length) addSlot('default', content);
  return block;
}

function fallback(block: Block, locale: string) {
  const { name, props } = block;
  if (name === 'DemoFrame' || name === 'TourFrame') {
    const target = new URL('demo/', site.url);
    target.searchParams.set('locale', locale);
    if (props.scenario) target.searchParams.set('scenario', String(props.scenario));
    if (props.id || props.tour) target.searchParams.set('tour', String(props.id ?? props.tour));
    if (props.route) target.hash = String(props.route);
    return `[${props.title}](${target.href})`;
  }
  if (name === 'ReleaseList')
    return snapshot.releases
      .map((item) => `### [${item.name}](${item.url})\n\n${item.highlights.join('\n\n')}`)
      .join('\n\n');
  return props.title ? '**' + props.title + '**' : '';
}

export function prepare(article: Article, exported: Set<string>) {
  const source = expand(article.body, article.path);
  const locale = String(article.frontmatter.locale);
  const tokens = md.parse(
    outsideFences(source, (line) =>
      line.replace(/^<template #(\w+)(?:="\{ demoHref \}")?>$/, '<template data-slot="$1">'),
    ),
    {},
  );
  const headings: { id: string; title: string; level: string }[] = [];
  for (const [index, token] of tokens.entries()) {
    if (token.type === 'heading_open')
      headings.push({
        level: token.tag,
        id: String(token.attrGet('id')),
        title: tokens[index + 1]!.content,
      });
    for (const child of token.children ?? []) {
      const key = child.type === 'image' ? 'src' : 'href';
      const href = child.attrGet(key);
      if (typeof href !== "string" || !href || /^(?:https?:|mailto:|#|\/\/)/.test(href)) continue;
      const url = new URL(href, 'https://docs.invalid/' + article.relativePath);
      child.attrSet(key, site.base + route(url.pathname.slice(1)) + url.search + url.hash);
    }
  }
  const html = md.renderer.render(tokens, md.options, {});
  const blocks: Block[] = [];
  const body = html.replace(/<([A-Z]\w*)\b([^>]*?)(?:\/>|>([\s\S]*?)<\/\1>)/g, (_, name, attrs, content) => {
    blocks.push(parseBlock(name, attrs, content ?? ''));
    return `<!--block-${blocks.length - 1}-->`;
  });
  let heading = 0;
  const markdown = outsideFences(source, (line) => {
    if (/^#{1,6} /.test(line)) {
      const id = headings[heading++]?.id;
      if (id) line = `<a id="${escape(id)}"></a>\n\n` + line.replace(/\s*\{#[^}]+\}$/, '');
    }
    if (/^<\/(?:[A-Z]\w*|template)>/.test(line)) return '';
    if (line.startsWith('<template #'))
      return /^<template #(windows|linux)>/.test(line)
        ? '**' + (line.includes('windows') ? 'Windows' : 'Linux') + '**'
        : '';
    if (line.includes('<InlineButtons ')) return '';
    const tag = /^<([A-Z]\w*)\b([^>]*)>/.exec(line);
    if (tag) return fallback(parseBlock(tag[1]!, tag[2]!, ''), locale);
    return line
      .replace(/<a :href="demoHref" target="_self">([^<]*)<\/a>/g, `[$1](${site.url}demo/?locale=${locale})`)
      .replace(/\]\(([^)\s]+)\)/g, (original, href) => {
        if (/^(?:https?:|mailto:|#|\/\/)/.test(href)) return original;
        const url = new URL(href, 'https://docs.invalid/' + article.relativePath);
        let path = url.pathname
          .slice(1)
          .replace(/\.html$/, '.md')
          .replace(/\/$/, '/index.md');
        if (!exported.has(path)) path = route(url.pathname.slice(1));
        else path = 'markdown/' + path;
        return `](${site.url}${path}${url.search}${url.hash})`;
      });
  });
  return { body, blocks, headings, markdown };
}

export function searchRecords(prepared: ReturnType<typeof prepare>, path: string, title: string) {
  const records = [];
  const { base } = site;
  const prose = prepared.markdown.replace(/```[\s\S]*?```/g, '');
  for (const part of prose.split(/(?=^##+ )/m)) {
    const section = /^##+ (.+)/.exec(part)?.[1] ?? '';
    const anchor = prepared.headings.find((h) => h.title === section)?.id;
    records.push({ title, section, href: base + route(path) + (anchor ? '#' + anchor : ''), text: part });
  }
  return records;
}
