import { expect, it } from 'vitest';
import { defaults } from '@tiktools/stage-alerts';
import { stageExport } from '@demo/alerts/export.ts';

it('exports only validated Stage fields and derives a safe JSON filename', () => {
  const draft = { ...defaults(), document: 'draft_2' };
  const request = { id: 1, method: 'export', scene: JSON.stringify({ ...draft, secret: 'not exported' }) };
  const file = stageExport(request);
  expect(file?.filename).toBe('draft_2.json');
  expect(JSON.parse(file?.json ?? 'null')).toEqual(draft);
  for (const override of [
    { method: 'download' }, { id: 0 }, { id: 1.5 }, { url: 'https://example.org/' }, { filename: 'file.html' },
    { scene: 'bad JSON' }, { scene: '{}' }, { scene: draft },
    { scene: JSON.stringify({ ...draft, document: '../bad' }) },
    { scene: JSON.stringify({ ...draft, image: 'a'.repeat(65536) }) },
    { scene: JSON.stringify({ ...draft, image: '界'.repeat(22000) }) },
  ]) expect(stageExport({ ...request, ...override })).toBeUndefined();
});
