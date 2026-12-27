import { describe, expect, test, vi } from 'vitest';
import { copyText } from '@/web-app/clipboard.ts';

describe('overlay clipboard', () => {
  test('reports success only when writeText resolves', async () => {
    vi.stubGlobal('navigator', { clipboard: { writeText: async () => undefined } });
    expect(await copyText('https://example.test/overlay')).toBe(true);
  });

  test('reports failure when the clipboard API rejects or is missing', async () => {
    vi.stubGlobal('navigator', { clipboard: { writeText: async () => { throw new Error('denied'); } } });
    expect(await copyText('https://example.test/overlay')).toBe(false);
    vi.stubGlobal('navigator', {});
    expect(await copyText('https://example.test/overlay')).toBe(false);
  });
});
