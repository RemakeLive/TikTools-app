import { expect, test } from 'bun:test';
import { indexableDocument } from './search-policy.ts';
test('search explicitly excludes historical, draft, internal and compatibility material', () => {
  const reviewed = { contentStatus: 'reviewed', audience: 'user', featureStatus: 'available' };
  expect(indexableDocument(reviewed)).toBe(true);
  for (const override of [{ featureStatus: 'historical' }, { contentStatus: 'draft' }, { audience: 'internal' }, { search: false }]) expect(indexableDocument({ ...reviewed, ...override })).toBe(false);
  expect(indexableDocument({})).toBe(false);
});

test('indexes included reference sections and tracks their dependencies', async () => {
  const { mkdtemp, rm, writeFile } = await import('node:fs/promises');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const { createMarkdownRenderer } = await import('@remakelive/vizepress');
  const { renderDocSearch } = await import('./search-policy.ts');
  const { contentRoot } = await import('./content.ts');
  const directory = await mkdtemp(join(tmpdir(), 'tiktools-search-'));
  try {
    const path = join(directory, 'guide.md');
    const fragment = join(directory, 'reference.md');
    await writeFile(fragment, '## Generated reference\n\nSearchable content.\n');
    // VizePress currently shares the first renderer root across calls (#440).
    const renderer = await createMarkdownRenderer(contentRoot);
    const env = { path, relativePath: 'guide.md', cleanUrls: false, frontmatter: { contentStatus: 'reviewed' }, includes: [] as string[] };
    const html = await renderDocSearch('# Guide\n\n<!--@include: ./reference.md-->', env, renderer);
    expect(html).toContain('Searchable content.');
    expect(env.includes).toContain(fragment);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
