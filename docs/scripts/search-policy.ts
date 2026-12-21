import type { DefaultTheme } from '@remakelive/vizepress';
export function indexableDocument(frontmatter: Record<string, unknown>): boolean {
  return frontmatter.search !== false && frontmatter.contentStatus === 'reviewed' && frontmatter.featureStatus !== 'historical' && frontmatter.audience !== 'internal';
}
export const renderDocSearch: NonNullable<DefaultTheme.LocalSearchOptions['_render']> = async (source, env, md) => {
  const html = await md.renderAsync(source, env);
  return indexableDocument(env.frontmatter ?? {}) ? html : '';
};
