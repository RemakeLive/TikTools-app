import { appearanceTokens, appearancePreset, appearancePresetIds, appearanceAccentColors, defaultAppearance, type Appearance } from '@remakelive/ui/themes';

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

export const tuningChoices = {
  density: ['compact', 'normal', 'spacious'],
  shadow: ['none', 'soft', 'medium', 'raised'],
  motion: ['none', 'fast', 'normal'],
} as const;
export const tuningRanges = { radius: [0, 24], fontSize: [12, 18] } as const;
export type AppearanceTuning = Partial<Pick<Appearance, keyof typeof tuningChoices | keyof typeof tuningRanges>>;
const tuningTokens = {
  density: /^--(?:control-(?:height-|padding-)|space-)/,
  radius: /^--radius-/,
  fontSize: /^--font-size-/,
  shadow: /^--shadow-/,
  motion: /^--duration-/,
};

export function isAppearanceTuning(value: unknown): value is AppearanceTuning {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  return Object.entries(value).every(([key, item]) => {
    if (key === 'radius' || key === 'fontSize') {
      const [min, max] = tuningRanges[key];
      return Number.isInteger(item) && item >= min && item <= max;
    }
    return (key === 'density' || key === 'shadow' || key === 'motion') && tuningChoices[key].some(choice => item === choice);
  });
}

export function appAppearanceTokens(preset: AppThemePreset, accent: AppAccent, mode: 'dark' | 'light', tuning: AppearanceTuning = {}): Record<string, string> {
  const settings = themeAppearance(preset);
  if (!settings && accent === 'default' && !Object.keys(tuning).length) return {};
  const tokens = appearanceTokens({ ...(settings ?? defaultAppearance()), ...tuning, ...(accent === 'default' ? {} : { accent }) }, mode);
  if (!settings) {
    // Do not change legacy spacing, typography or surfaces when changing only accent.
    const allowed = Object.entries(tuningTokens).filter(([field]) => Object.hasOwn(tuning, field));
    for (const key of Object.keys(tokens)) {
      if (accent !== 'default' && accentToken.test(key)) continue;
      if (!allowed.some(([, pattern]) => pattern.test(key))) delete tokens[key];
    }
  }
  return tokens;
}
