import { expect, it, vi } from 'vitest';
import { applyAppTheme, isAppTheme, systemTheme } from '../../../../../src/web/shared/lib/app-theme.ts';

it('accepts only explicit theme ids', () => {
  expect(isAppTheme('dark')).toBe(true);
  expect(isAppTheme('light')).toBe(true);
  expect(isAppTheme('system')).toBe(false);
  expect(isAppTheme(undefined)).toBe(false);
});

it('falls back to dark without matchMedia and honours a light preference', () => {
  vi.stubGlobal('matchMedia', undefined);
  expect(systemTheme()).toBe('dark');
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  expect(systemTheme()).toBe('light');
  vi.unstubAllGlobals();
});

it('applies the theme to both the data attribute and the color scheme', () => {
  applyAppTheme('light');
  expect(document.documentElement.dataset.theme).toBe('light');
  expect(document.documentElement.style.colorScheme).toBe('light');
  applyAppTheme('dark');
  expect(document.documentElement.dataset.theme).toBe('dark');
  expect(document.documentElement.style.colorScheme).toBe('dark');
});
