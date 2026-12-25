import { expect, it, vi } from 'vitest';
import { applyAppTheme, isAppTheme, systemTheme } from '@/shared/lib/app-theme.ts';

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

it('applies every theme and accent, resets overrides and persists the choice', async () => {
  const { appThemePresets, appAccentColors, presetAccent } = await import('@/shared/lib/app-appearance.ts');
  const { applyAppAppearance, currentAppAppearance, loadAppAppearancePreference, setAppAppearancePreference } = await import('@/shared/lib/app-theme.ts');
  const root = document.documentElement;
  for (const preset of appThemePresets) {
    for (const accent of appAccentColors) {
      applyAppAppearance({ preset, accent });
      expect(root.style.getPropertyValue('--color-accent')).toBe(accent);
      expect(root.style.getPropertyValue('--color-text-on-accent')).toMatch(/^#(?:000000|ffffff)$/);
      expect(currentAppAppearance()).toEqual({ preset, accent });
    }
    applyAppAppearance({ preset, accent: 'default' });
    if (!['dark','light','system'].includes(preset)) expect(root.style.getPropertyValue('--color-accent')).toBe(presetAccent(preset));
  }
  setAppAppearancePreference({ preset: 'emerald', accent: '#7c3aed' });
  expect(loadAppAppearancePreference()).toEqual({ preset: 'emerald', accent: '#7c3aed' });
  applyAppAppearance({ preset: 'dark', accent: 'default' });
  expect(root.style.getPropertyValue('--color-accent')).toBe('');
  expect(root.style.getPropertyValue('--color-bg-panel')).toBe('');
  expect(root.dataset.appearance).toBeUndefined();
  localStorage.removeItem('tiktools-appearance-v1');
  localStorage.removeItem('tiktok-live-theme');
});

it('migrates legacy theme and ignores malformed preferences', async () => {
  const { loadAppAppearancePreference } = await import('@/shared/lib/app-theme.ts');
  localStorage.setItem('tiktok-live-theme','light');
  localStorage.setItem('tiktools-appearance-v1','{"preset":"bogus","accent":"#000000"}');
  expect(loadAppAppearancePreference()).toEqual({ preset: 'light', accent: 'default' });
  localStorage.removeItem('tiktools-appearance-v1');
  localStorage.removeItem('tiktok-live-theme');
});
