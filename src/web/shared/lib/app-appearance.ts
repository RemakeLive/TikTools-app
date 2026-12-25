import { appearanceTokens, appearancePreset, appearancePresetIds, appearanceAccentColors, defaultAppearance, type Appearance } from '@remakelive/themes';

export const appThemePresets = ['dark', 'light', 'system', ...appearancePresetIds] as const;
export type AppThemePreset = typeof appThemePresets[number];
export const appAccentColors = appearanceAccentColors;
export type AppAccent = 'default' | typeof appAccentColors[number];
export const isAppThemePreset = (value: unknown): value is AppThemePreset => appThemePresets.some(preset => preset === value);
export const isAppAccent = (value: unknown): value is AppAccent => value === 'default' || appAccentColors.some(accent => accent === value);

/* Legacy choices retain TikTools' original CSS. All other presets are shared. */
export function themeAppearance(preset: AppThemePreset): Appearance | undefined {
  if (preset === 'dark' || preset === 'light' || preset === 'system') return undefined;
  return appearancePreset(preset);
}

export function presetAccent(preset: AppThemePreset): string {
  return themeAppearance(preset)?.accent ?? '#2a4ab4';
}

const accentToken = /^(?:--color-(?:accent(?:-|$)|text-accent$|text-on-accent$|text-on-selection$|bg-selected(?:-|$)|border-(?:focus|selected)$|profile-active-))/;

export function appAppearanceTokens(preset: AppThemePreset, accent: AppAccent, mode: 'dark' | 'light'): Record<string, string> {
  const settings = themeAppearance(preset);
  if (!settings && accent === 'default') return {};
  const tokens = appearanceTokens({ ...(settings ?? defaultAppearance()), ...(accent === 'default' ? {} : { accent }) }, mode);
  if (!settings) {
    // Do not change legacy spacing, typography or surfaces when changing only accent.
    for (const key of Object.keys(tokens)) if (!accentToken.test(key)) delete tokens[key];
  }
  // Native menu/profile/list recipes predate customizable themes. Keep the
  // selection readable independently of the active text and danger colors.
  const foreground = tokens['--color-profile-active-muted'];
  if (foreground) tokens['--color-profile-active-text'] = foreground;
  return tokens;
}
