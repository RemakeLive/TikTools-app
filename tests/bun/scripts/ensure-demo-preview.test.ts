import { expect, test } from 'bun:test';
import { isDemoPreviewFresh } from '../../../scripts/ci/ensure-demo-preview.ts';

const clean = {
  version: 1,
  kind: 'demo',
  sourceCommit: 'abc123',
  dirty: false,
  base: '/remakelive-studio/',
};

test('ensure-demo-preview reuses a clean matching demo bundle', () => {
  expect(isDemoPreviewFresh({
    force: false,
    provenance: () => clean,
    readText: (path) => path.endsWith('.build-info.json')
      ? JSON.stringify(clean)
      : '<html></html>',
  })).toBe(true);
});

test('ensure-demo-preview rebuilds when forced', () => {
  expect(isDemoPreviewFresh({
    force: true,
    provenance: () => clean,
    readText: () => JSON.stringify(clean),
  })).toBe(false);
});

test('ensure-demo-preview rejects dirty provenance for reuse', () => {
  expect(isDemoPreviewFresh({
    force: false,
    provenance: () => ({ ...clean, dirty: true }),
    readText: (path) => path.endsWith('.build-info.json')
      ? JSON.stringify({ ...clean, dirty: true })
      : '<html></html>',
  })).toBe(false);

  expect(isDemoPreviewFresh({
    force: false,
    provenance: () => clean,
    readText: (path) => path.endsWith('.build-info.json')
      ? JSON.stringify({ ...clean, dirty: true })
      : '<html></html>',
  })).toBe(false);
});

test('ensure-demo-preview rebuilds when commit or base drifts', () => {
  expect(isDemoPreviewFresh({
    force: false,
    provenance: () => ({ ...clean, sourceCommit: 'other' }),
    readText: (path) => path.endsWith('.build-info.json')
      ? JSON.stringify(clean)
      : '<html></html>',
  })).toBe(false);

  expect(isDemoPreviewFresh({
    force: false,
    provenance: () => ({ ...clean, base: '/other/' }),
    readText: (path) => path.endsWith('.build-info.json')
      ? JSON.stringify(clean)
      : '<html></html>',
  })).toBe(false);
});
