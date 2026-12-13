import MarkdownIt from 'markdown-it';
import { parse } from 'yaml';

export function frontmatter(source: string): Record<string, unknown> {
  const header = /^---\r?\n([\s\S]*?)\r?\n---\r?\n/.exec(source);
  return header ? parse(header[1]!) : {};
}

export function createMarkdownRenderer() {
  const md = new MarkdownIt({ html: true });
  md.core.ruler.before('inline', 'documentation-anchors', ({ tokens }) => {
    const used = new Set<string>();
    for (const [index, token] of tokens.entries()) {
      if (token.type !== 'heading_open') continue;
      const title = tokens[index + 1]!;
      const explicit = /\s*\{#([^}]+)\}\s*$/.exec(title.content);
      if (explicit) title.content = title.content.slice(0, explicit.index);
      const slug =
        explicit?.[1] ??
        title.content
          .normalize('NFKD')
          .replace(/[\u0300-\u036f]/gu, '')
          .replace(/[\s\x21-\x2f\x3a-\x40\x5b-\x60\x7b-\x7e“”‘’]+/gu, '-')
          .replace(/^-|-$/g, '')
          .replace(/^(\d)/, '_$1')
          .toLowerCase();
      let id = slug;
      for (let suffix = 1; used.has(id); suffix++) id = slug + '-' + suffix;
      used.add(id);
      token.attrSet('id', id);
    }
  });
  md.core.ruler.after('inline', 'heading-links', ({ tokens, Token }) => {
    for (const [index, token] of tokens.entries()) {
      if (token.type !== 'heading_open') continue;
      const title = tokens[index + 1]!;
      const link = new Token('link_open', 'a', 1);
      link.attrSet('href', '#' + token.attrGet('id'));
      link.attrSet('class', 'header-anchor');
      link.attrSet('aria-label', title.content);
      title.children?.push(link, new Token('link_close', 'a', -1));
    }
  });
  return md;
}
