import { describe, expect, it } from 'vitest';
import { nextTick, ref } from 'vue';
import { globalsFromRows, rowsFromGlobals, useGlobalsDraft, validateGlobalRows } from '@/features/edit-runtime-globals/model/globals-draft.ts';
import { defined } from '@tests/shared/index.ts';

describe('globals draft rows', () => {
  it('builds sorted rows and converts them back ignoring empty keys', () => {
    const rows = rowsFromGlobals({ port: '8080', host: 'localhost' });
    expect(rows.map((row) => row.key)).toEqual(['host', 'port']);
    expect(globalsFromRows([...rows, { id: -1, key: '', value: '' }])).toEqual({ host: 'localhost', port: '8080' });
  });

  it('flags missing, invalid and duplicate keys', () => {
    const errors = validateGlobalRows([
      { id: 1, key: '', value: '' },
      { id: 2, key: '', value: 'orphan' },
      { id: 3, key: '9lives', value: '' },
      { id: 4, key: 'port', value: '1' },
      { id: 5, key: 'port', value: '2' },
    ]);
    expect([...errors]).toEqual([
      [2, 'emptyKey'],
      [3, 'invalidKey'],
      [4, 'duplicateKey'],
      [5, 'duplicateKey'],
    ]);
  });

  it('rejects unsafe browser integers and reserved names without changing desktop validation', () => {
    const rows = [
      { id: 1, key: 'limit', kind: 'number', value: '9007199254740993' },
      { id: 2, key: 'ratio', kind: 'number', value: '1.25' },
      { id: 3, key: 'constructor', kind: 'text', value: 'name' },
    ] as const;
    expect([...validateGlobalRows(rows, true)]).toEqual([[1, 'unsafeInteger'], [3, 'reservedKey']]);
    expect(validateGlobalRows(rows).size).toBe(0);
  });

  it('counts characters and list entries using the portable document limits', () => {
    const rows = [
      { id: 1, key: 'title', kind: 'text', value: '𐍈'.repeat(512) },
      { id: 2, key: 'subtitle', kind: 'text', value: 'a'.repeat(513) },
      { id: 3, key: 'names', kind: 'list', value: JSON.stringify(['x'.repeat(129)]) },
      { id: 4, key: 'options', kind: 'list', value: JSON.stringify(Array(33).fill('a')) },
    ] as const;
    expect([...validateGlobalRows(rows, true)]).toEqual([[2, 'valueTooLong'], [3, 'invalidList'], [4, 'invalidList']]);
    expect(validateGlobalRows(rows).size).toBe(0);
  });
});

describe('useGlobalsDraft', () => {
  it('follows the source until edited', async () => {
    const source = ref<Record<string, string>>({ a: '1' });
    const draft = useGlobalsDraft(source);
    source.value = { a: '1', b: '2' };
    await nextTick();
    expect(draft.rows.value.map((row) => row.key)).toEqual(['a', 'b']);
    draft.update(defined(draft.rows.value[0]).id, { value: 'changed' });
    source.value = { z: '9' };
    await nextTick();
    expect(draft.dirty.value).toBe(true);
    expect(draft.rows.value.map((row) => row.key)).toEqual(['a', 'b']);
    draft.markSaved();
    source.value = { z: '9' };
    await nextTick();
    expect(draft.rows.value.map((row) => row.key)).toEqual(['z']);
  });

  it('blocks saving while any row is invalid', () => {
    const draft = useGlobalsDraft(ref({}));
    draft.add();
    expect(draft.blocked.value).toBe(false);
    draft.update(defined(draft.rows.value[0]).id, { value: 'needs key' });
    expect(draft.blocked.value).toBe(true);
    draft.remove(defined(draft.rows.value[0]).id);
    expect(draft.blocked.value).toBe(false);
    expect(draft.dirty.value).toBe(true);
  });

  it('discards unsaved edits back to the stored values', () => {
    const draft = useGlobalsDraft(ref({ a: '1' }));
    draft.update(defined(draft.rows.value[0]).id, { value: 'changed' });
    draft.add();
    draft.discard();
    expect(draft.rows.value.map((row) => [row.key, row.value])).toEqual([['a', '1']]);
    expect(draft.dirty.value).toBe(false);
  });
});
