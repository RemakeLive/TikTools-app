import type { DocumentFiles, DocumentRow } from '@/web-app/document-files.ts';

export function documentName({ id, revision }: DocumentRow) {
  // Keep the ZIP flat even if a future document type accepts paths.
  if (!/^[a-z][a-z0-9-]*$/.test(id) || !Number.isSafeInteger(revision) || revision < 1) {
    throw Error('Invalid portable filename');
  }
  return id + '-r' + revision + '.tiktools.json';
}

export async function documentArchive(files: DocumentFiles) {
  const rows = files.rows.value;
  const { zipSync } = await import('fflate');
  if (files.rows.value !== rows) throw Error('The document list changed');
  const entries: Record<string, Uint8Array> = {};
  const encoder = new TextEncoder();
  for (const row of rows) {
    if (!row.bytes) continue;
    const name = documentName(row);
    if (Object.hasOwn(entries, name)) throw Error('Duplicate portable document');
    // Use the same allowlist, revision and account checks as a single download.
    entries[name] = encoder.encode(files.download(row));
  }
  if (!Object.keys(entries).length) throw Error('No portable documents');
  return new Blob([zipSync(entries, { level: 1 })], { type: 'application/zip' });
}
