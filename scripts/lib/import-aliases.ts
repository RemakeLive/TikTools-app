// Module specifiers and glob patterns use aliases; filesystem paths have
// their own resolution rules.
const DEEP_IMPORT = /\b(?:from\s+|import\s*(?:\(\s*)?|require(?:\.resolve)?\s*\(\s*|import\.meta\.resolve\s*\(\s*|(?:mock|doMock|unmock|importActual)\s*\(\s*)['"`](?:\.\.\/){4,}/g;
const GLOB_IMPORT = /\bimport\.meta\.glob(?:<[^>\n]+>)?\s*\(\s*(\[[^\]]*\]|['"`][^'"`]*['"`])/g;
const DEEP_GLOB = /['"`]!?(?:\.\.\/){4,}/g;

export function deepImportOffsets(source: string): number[] {
  const offsets = Array.from(source.matchAll(DEEP_IMPORT), match => match.index);
  for (const match of source.matchAll(GLOB_IMPORT)) {
    const patterns = match[1] ?? '';
    const start = match.index + match[0].lastIndexOf(patterns);
    for (const pattern of patterns.matchAll(DEEP_GLOB)) offsets.push(start + pattern.index);
  }
  return offsets.sort((left, right) => left - right);
}
