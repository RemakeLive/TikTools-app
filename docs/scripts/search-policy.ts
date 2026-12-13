export function indexableDocument(frontmatter: Record<string, unknown>): boolean {
  return frontmatter.search !== false && frontmatter.contentStatus === 'reviewed' && frontmatter.featureStatus !== 'historical' && frontmatter.audience !== 'internal';
}
