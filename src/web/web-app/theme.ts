import { applyAppAppearance } from '@/shared/lib/app-theme.ts';

export type WebThemePreference = 'light' | 'dark' | 'system';
export type ResolvedWebTheme = 'light' | 'dark';

let stopSystemListener: (() => void) | undefined;

export function isWebThemePreference(value: unknown): value is WebThemePreference {
  return value === 'light' || value === 'dark' || value === 'system';
}

export function resolveWebTheme(preference: WebThemePreference): ResolvedWebTheme {
  if (preference === 'light' || preference === 'dark') return preference;
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return 'dark';
  return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
}

function paint(theme: ResolvedWebTheme): void {
  applyAppAppearance({ preset: theme === 'light' ? 'tiktoolsLight' : 'tiktoolsDark', accent: 'default' });
}

/** Apply light, dark or system appearance and follow OS changes while system is selected. */
export function applyWebTheme(preference: WebThemePreference): void {
  stopSystemListener?.();
  stopSystemListener = undefined;
  paint(resolveWebTheme(preference));
  if (preference !== 'system' || typeof window.matchMedia !== 'function') return;
  const media = window.matchMedia('(prefers-color-scheme: light)');
  const change = () => paint(resolveWebTheme('system'));
  media.addEventListener('change', change);
  stopSystemListener = () => media.removeEventListener('change', change);
}
