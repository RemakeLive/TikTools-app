import { computed, shallowRef } from 'vue';
import { expect, test, vi } from 'vitest';
import { unzipSync } from 'fflate';
import { documentArchive } from '@/features/cloud-account/model/document-archive.ts';
import type { DocumentFiles, DocumentRow } from '@/web-app/document-files.ts';
import { defined } from '@tests/shared/index.ts';

const settings: DocumentRow = { kind: 'preferences', id: 'preferences', revision: 3, bytes: 117 };
const rules: DocumentRow = { kind: 'automations', id: 'automations', revision: 8, bytes: 493 };

function setup(records: DocumentRow[]) {
  const source = shallowRef(records);
  const download = vi.fn(({ id, revision }: Pick<DocumentRow, 'id' | 'revision'>) => JSON.stringify({ id, revision }));
  const files: DocumentFiles = {
    rows: computed(() => source.value), fileLimit: 65536, download, review: () => 'invalid',
  };
  return { source, download, files };
}

test('a ZIP contains only the reviewed single-file downloads, with their saved revisions', async () => {
  const { files, download } = setup([
    settings, rules, { id: 'unknown', revision: 1 }, { kind: 'plugin', id: 'web-plugin-tts', revision: 3 },
  ]);
  const file = await documentArchive(files);
  expect(file.type).toBe('application/zip');
  const contents = unzipSync(new Uint8Array(await file.arrayBuffer()));
  const name = 'preferences-r3.tiktools.json';
  expect(Object.keys(contents).sort()).toEqual(['automations-r8.tiktools.json', name]);
  const exported = defined(contents[name], 'preferences file');
  expect(JSON.parse(new TextDecoder().decode(exported))).toEqual({ id: settings.id, revision: settings.revision });
  expect(download).toHaveBeenCalledTimes(2);
});

test('an expired account or a changed revision prevents a partial export', async () => {
  const { files, source, download } = setup([settings, rules]);
  const pending = documentArchive(files);
  source.value = [settings];
  await expect(pending).rejects.toThrow();
  expect(download).not.toHaveBeenCalled();
  download.mockImplementationOnce(() => { throw Error('Session changed'); });
  await expect(documentArchive(files)).rejects.toThrow();
});

test('an archive never creates directories from a future document name', async () => {
  const { files, download } = setup([{ ...settings, id: 'folder/subfolder' }]);
  await expect(documentArchive(files)).rejects.toThrow();
  expect(download).not.toHaveBeenCalled();
});
