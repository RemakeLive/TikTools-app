import { readFileSync } from 'node:fs';
import { repositoryPath } from '@tests/shared/repository-path.ts';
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

it('imports only bounded presentation fields and retains legacy surfaces for partial overrides', async () => {
  const { parseThemeJson, applyAppAppearance } = await import('@/shared/lib/app-theme.ts');
  const base = { preset: 'light', accent: 'default' };
  const theme = (tuning: unknown) => JSON.stringify({ version: 1, appearance: { ...base, tuning } });
  for (const tuning of [{ radius: -1 }, { fontSize: 20 }, { density: 'custom' },
    { shadow: 'url(x)' }, { motion: 'slow' }, { surfaces: {} }, null, []]) {
    expect(parseThemeJson(theme(tuning))).toBeUndefined();
  }
  const imported = parseThemeJson(theme({ fontSize: 16, motion: 'none', density: 'compact' }));
  if (!imported) throw Error('Expected a valid appearance');
  applyAppAppearance(imported);
  const style = document.documentElement.style;
  expect(style.getPropertyValue('--font-size-md')).toBe('16px');
  expect(style.getPropertyValue('--duration-normal')).toBe('0ms');
  expect(style.getPropertyValue('--color-bg-panel')).toBe('');
  expect(style.getPropertyValue('--color-accent')).toBe('');
  expect(style.getPropertyValue('--radius-md')).toBe('');
  applyAppTheme('dark');
  expect(style.getPropertyValue('--font-size-md')).toBe('');
});

function luminance(hex: string) {
  expect(hex).toMatch(/^#[a-f\d]{6}$/i);
  const channel = (offset: number) => {
    const s = parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return channel(1) * 0.2126 + channel(3) * 0.7152 + channel(5) * 0.0722;
}

it('keeps normal text readable on panel, accent and selection across the entire catalog', async () => {
  const { appThemePresets, appAccentColors, appAppearanceTokens, themeAppearance } = await import('@/shared/lib/app-appearance.ts');
  const css = readFileSync(repositoryPath('src/web/app/styles/tokens.css'), 'utf8');
  const legacy = css.split(":root[data-theme='light']");
  for (const preset of appThemePresets) {
    const mode = themeAppearance(preset)?.mode ?? preset;
    for (const resolved of ['light', 'dark'] as const) {
      if (mode !== 'system' && mode !== resolved) continue;
      const source = legacy[resolved === 'light' ? 1 : 0] ?? '';
      const fallback = Object.fromEntries(Array.from(source.matchAll(/--color-([\w-]+):\s*(#[\da-f]{6}|var\(--color-[\w-]+\))/gi),
        ([, key, value]) => [key, value]));
      for (const accent of ['default', ...appAccentColors] as const) {
        const tokens = appAppearanceTokens(preset, accent, resolved);
        const color = (key: string): string => {
          const value = tokens['--color-' + key] ?? fallback[key] ?? '';
          if (!value) throw Error([preset, resolved, accent, key, source.length].join(" "));
          return value.startsWith('var(') ? color(value.slice(12, -1)) : value;
        };
        for (const [ink, bg] of [['text', 'bg-panel'], ['text-on-accent', 'accent'], ['text-on-selection', 'bg-selected']] as const) {
          const a = luminance(color(ink));
          const b = luminance(color(bg));
          const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
          expect(ratio, [preset, resolved, accent, ink].join(' ')).toBeGreaterThanOrEqual(4.5);
        }
      }
    }
  }
});
