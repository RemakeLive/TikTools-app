import { afterEach, describe, expect, test, vi } from 'vitest';
import { applyWebTheme, resolveWebTheme } from '@/web-app/theme.ts';

describe('web app theme', () => {
  afterEach(() => {
    applyWebTheme('dark');
    vi.unstubAllGlobals();
  });

  test('paints light and dark preferences onto the document', () => {
    applyWebTheme('light');
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(document.documentElement.style.colorScheme).toBe('light');
    applyWebTheme('dark');
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(document.documentElement.style.colorScheme).toBe('dark');
  });

  test('system follows prefers-color-scheme', () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('light'),
      addEventListener() { /* The system listener is covered by applyWebTheme. */ },
      removeEventListener() { /* No-op for this resolution check. */ },
    }));
    expect(resolveWebTheme('system')).toBe('light');
    applyWebTheme('system');
    expect(document.documentElement.dataset.theme).toBe('light');
  });
});
