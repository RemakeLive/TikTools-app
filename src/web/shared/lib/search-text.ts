/** Normalize a user-entered handle, including a single optional leading @. */
export function handleQuery(query: string): string {
  return query.trim().replace(/^@\s*/, '').toLowerCase();
}

/** Compare display fields against an already normalized query, independent of the host locale. */
export function includesSearchText(needle: string, ...fields: (string | undefined)[]): boolean {
  return fields.some((value) => value?.toLowerCase().includes(needle));
}
