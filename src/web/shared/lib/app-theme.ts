import { appStorage } from './app-storage.ts';
import { appAppearanceTokens, isAppAccent, isAppThemePreset, themeAppearance, type AppAccent, type AppThemePreset } from './app-appearance.ts';

export type AppTheme = 'dark' | 'light';
const THEME_STORAGE_KEY = 'tiktok-live-theme';
const APPEARANCE_STORAGE_KEY = 'tiktools-appearance-v1';
export interface AppAppearancePreference { preset: AppThemePreset; accent: AppAccent }
const defaults: AppAppearancePreference = { preset: 'dark', accent: 'default' };
let active: AppAppearancePreference = { ...defaults };
let appliedTokens = new Set<string>();
let systemListener: (() => void) | undefined;

export function isAppTheme(value: unknown): value is AppTheme { return value === 'dark' || value === 'light'; }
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
export function loadAppAppearancePreference(): AppAppearancePreference {
  try {
    const saved: unknown = JSON.parse(appStorage().getItem(APPEARANCE_STORAGE_KEY) ?? 'null');
    if (saved && typeof saved === 'object' && 'preset' in saved && 'accent' in saved &&
      isAppThemePreset(saved.preset) && isAppAccent(saved.accent)) return { preset: saved.preset, accent: saved.accent };
  } catch { /* Ignore malformed storage. */ }
  return { preset: loadAppThemePreference(), accent: 'default' };
}
export function currentAppAppearance(): AppAppearancePreference { return { ...active }; }
export function systemTheme(): AppTheme {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return 'dark';
  return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
}
function clearAppearance(): void {
  const root = document.documentElement;
  for (const key of appliedTokens) root.style.removeProperty(key);
  appliedTokens.clear();
  delete root.dataset.appearance;
  delete root.dataset.appearanceDots;
  delete root.dataset.appearanceFinish;
}
export function applyAppTheme(theme: AppTheme): void {
  systemListener?.(); systemListener = undefined;
  clearAppearance();
  active = { preset: theme, accent: 'default' };
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.style.colorScheme = theme;
}
export function applyAppAppearance(preference: AppAppearancePreference): void {
  const selected = isAppThemePreset(preference.preset) && isAppAccent(preference.accent) ? preference : defaults;
  const settings = themeAppearance(selected.preset);
  const mode = settings?.mode ?? selected.preset;
  const resolved = mode === 'system' ? systemTheme() : mode === 'light' ? 'light' : 'dark';
  applyAppTheme(resolved);
  active = { ...selected };
  const root = document.documentElement;
  const tokens = appAppearanceTokens(selected.preset, selected.accent, resolved);
  if (Object.keys(tokens).length) root.dataset.appearance = selected.preset;
  if (settings?.dots) root.dataset.appearanceDots = 'true';
  if (settings?.finish === 'tactile') root.dataset.appearanceFinish = 'tactile';
  for (const [key, value] of Object.entries(tokens)) { root.style.setProperty(key, value); appliedTokens.add(key); }
  if (mode === 'system' && typeof window.matchMedia === 'function') {
    const media = window.matchMedia('(prefers-color-scheme: light)');
    const change = () => applyAppAppearance(selected);
    media.addEventListener?.('change', change);
    systemListener = () => media.removeEventListener?.('change', change);
  }
}
export function setAppAppearancePreference(preference: AppAppearancePreference): void {
  applyAppAppearance(preference);
  try {
    appStorage().setItem(APPEARANCE_STORAGE_KEY, JSON.stringify(active));
    appStorage().setItem(THEME_STORAGE_KEY, currentAppTheme());
  } catch { /* The appearance still applies for this session. */ }
}
export function setAppThemePreference(theme: AppTheme): void { setAppAppearancePreference({ preset: theme, accent: 'default' }); }
