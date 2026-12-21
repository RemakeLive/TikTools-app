import { appStorage } from './app-storage.ts';

export type AppTheme = 'dark' | 'light';
const THEME_STORAGE_KEY = 'tiktok-live-theme';

export function isAppTheme(value: unknown): value is AppTheme {
  return value === 'dark' || value === 'light';
}

export function currentAppTheme(): AppTheme {
  const theme = document.documentElement.dataset.theme;
  return isAppTheme(theme) ? theme : 'dark';
}

export function loadAppThemePreference(): AppTheme {
  try {
    const theme = appStorage().getItem(THEME_STORAGE_KEY);
    if (isAppTheme(theme)) return theme;
  } catch { /* Storage may be unavailable. */ }
  return 'dark';
}

export function setAppThemePreference(theme: AppTheme): void {
  applyAppTheme(theme);
  try {
    appStorage().setItem(THEME_STORAGE_KEY, theme);
  } catch { /* The theme still applies for this session. */ }
}

/** A standalone browser demo starts from the reader's OS preference. */
export function systemTheme(): AppTheme {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return 'dark';
  return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
}

export function applyAppTheme(theme: AppTheme): void {
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.style.colorScheme = theme;
}
