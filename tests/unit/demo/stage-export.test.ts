import { expect, it } from 'vitest';
import { defaults } from '@tiktools/stage-alerts';
import { stageExport } from '@demo/alerts/export.ts';

it('exports only validated Stage fields and derives a safe JSON filename', () => {
  const draft = { ...defaults(), document: 'draft_2' };
  const request = { ...draft, secret: 'not exported', filename: 'file.html', url: 'https://example.org/' };
  const file = stageExport(request);
  expect(file?.filename).toBe('draft_2.json');
  expect(JSON.parse(file?.json ?? 'null')).toEqual(draft);
  for (const invalid of [null, {}, 'bad JSON', { ...draft, document: '../bad' }, { ...draft, version: 10 }]) {
    expect(stageExport(invalid)).toBeUndefined();
  }
});
