import { shallowRef } from 'vue';
import { appStorage } from './app-storage.ts';
import { isAppearanceTuning, type AppearanceTuning, appAppearanceTokens, isAppAccent, isAppThemePreset, themeAppearance, type AppAccent, type AppThemePreset } from './app-appearance.ts';

export type AppTheme = 'dark' | 'light';
const THEME_STORAGE_KEY = 'tiktok-live-theme';
const APPEARANCE_STORAGE_KEY = 'tiktools-appearance-v1';
export interface AppAppearancePreference { preset: AppThemePreset; accent: AppAccent; tuning?: AppearanceTuning }

function preferenceFrom(value: unknown): AppAppearancePreference | undefined {
  if (!value || typeof value !== 'object' || !('preset' in value) || !('accent' in value) ||
      !isAppThemePreset(value.preset) || !isAppAccent(value.accent) ||
      Object.keys(value).some(key => !['preset', 'accent', 'tuning'].includes(key))) return;
  const base = { preset: value.preset, accent: value.accent };
  if (!('tuning' in value)) return base;
  if (isAppearanceTuning(value.tuning)) return { ...base, tuning: { ...value.tuning } };
}

export function parseThemeJson(text: string): AppAppearancePreference | undefined {
  if (text.length > 4096) return;
  try {
    const data: unknown = JSON.parse(text);
    if (data && typeof data === 'object' && 'version' in data && data.version === 1 && 'appearance' in data) {
      return preferenceFrom(data.appearance);
    }
  } catch { /* Invalid imports leave the active appearance intact. */ }
}

const defaults: AppAppearancePreference = { preset: 'dark', accent: 'default' };
const active = shallowRef<AppAppearancePreference>({ ...defaults });
let appliedTokens = new Set<string>();
let systemListener: (() => void) | undefined;
let appearanceRevision = 0;

export function isAppTheme(value: unknown): value is AppTheme { return value === 'dark' || value === 'light'; }
export function currentAppTheme(): AppTheme {
  const theme = document.documentElement.dataset.theme;
  return isAppTheme(theme) ? theme : 'dark';
}
function loadStoredAppTheme(): AppTheme | undefined {
  try {
    const theme = appStorage().getItem(THEME_STORAGE_KEY);
    if (isAppTheme(theme)) return theme;
  } catch { /* Storage may be unavailable. */ }
}
export function loadAppThemePreference(fallback: AppTheme = 'dark'): AppTheme {
  return loadStoredAppTheme() ?? fallback;
}
export function loadStoredAppAppearance(): AppAppearancePreference | undefined {
  try {
    const saved: unknown = JSON.parse(appStorage().getItem(APPEARANCE_STORAGE_KEY) ?? 'null');
    const preference = preferenceFrom(saved);
    if (preference) return preference;
  } catch { /* Ignore malformed storage. */ }
  const theme = loadStoredAppTheme();
  if (theme) return { preset: theme, accent: 'default' };
}
export function loadAppAppearancePreference(fallback: AppTheme = 'dark'): AppAppearancePreference {
  return loadStoredAppAppearance() ?? { preset: fallback, accent: 'default' };
}
export function currentAppAppearance(): AppAppearancePreference { return { ...active.value }; }
export function currentAppAppearanceRevision(): number { return appearanceRevision; }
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
}
export function applyAppTheme(theme: AppTheme): void {
  systemListener?.(); systemListener = undefined;
  clearAppearance();
  active.value = { preset: theme, accent: 'default' };
  appearanceRevision += 1;
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.style.colorScheme = theme;
}
export function applyAppAppearance(preference: AppAppearancePreference): void {
  const selected = preferenceFrom(preference) ?? defaults;
  const settings = themeAppearance(selected.preset);
  const mode = settings?.mode ?? selected.preset;
  const resolved = mode === 'system' ? systemTheme() : mode === 'light' ? 'light' : 'dark';
  applyAppTheme(resolved);
  active.value = { ...selected };
  const root = document.documentElement;
  const tokens = appAppearanceTokens(selected.preset, selected.accent, resolved, selected.tuning);
  if (Object.keys(tokens).length) root.dataset.appearance = selected.preset;
  if (settings?.dots) root.dataset.appearanceDots = 'true';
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
    appStorage().setItem(APPEARANCE_STORAGE_KEY, JSON.stringify(active.value));
    appStorage().setItem(THEME_STORAGE_KEY, currentAppTheme());
  } catch { /* The appearance still applies for this session. */ }
}
export function setAppThemePreference(theme: AppTheme): void { setAppAppearancePreference({ preset: theme, accent: 'default' }); }
