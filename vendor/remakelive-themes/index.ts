export type ThemeMode = 'dark' | 'light' | 'system';
export interface Appearance {
  mode: ThemeMode;
  density: 'compact' | 'normal' | 'spacious' | 'custom';
  height: number;
  radius: number;
  accent: string;
  dots: boolean;
  source: boolean;
  surfaces: Partial<Record<'app' | 'panel' | 'card' | 'control', string>>;
  font: 'sans' | 'brand' | 'mono' | 'serif';
  fontSize: number;
  weight: 400 | 500 | 600;
  borderWidth: number;
  borderColor: string;
  borderOpacity: number;
  shadow: 'none' | 'soft' | 'medium' | 'raised';
  finish: 'flat' | 'tactile';
  motion: 'none' | 'fast' | 'normal';
}

export const defaultAppearance = (): Appearance => ({
  mode: 'dark', density: 'normal', height: 32, radius: 6, accent: '#6d8cf0', dots: false, source: false,
  surfaces: {}, font: 'sans', fontSize: 13, weight: 400, borderWidth: 1, borderColor: '',
  borderOpacity: 100, shadow: 'medium', finish: 'flat', motion: 'normal',
});

export const tikToolsAppearance = (mode: 'dark' | 'light' = 'dark'): Appearance => ({
  ...defaultAppearance(),
  mode,
  accent: '#d81b3c',
  dots: true,
  radius: 12,
  weight: 500,
  borderColor: mode === 'dark' ? '#30313c' : '#e0e2e8',
  font: 'brand',
  finish: 'tactile',
  shadow: mode === 'dark' ? 'medium' : 'soft',
  surfaces: mode === 'dark'
    ? { app: '#0b0c10', panel: '#15161d', card: '#1c1e27', control: '#252834' }
    : { app: '#fff7f8', panel: '#ffffff', card: '#ffffff', control: '#fff5f6' },
});

/** The catalog and consumers share one set of named appearance presets. */
export const appearancePresetIds = ['tiktoolsDark', 'tiktoolsLight', 'default', 'remakeLight', 'compact', 'emerald', 'warmLight', 'highContrast'] as const;
export type AppearancePresetId = typeof appearancePresetIds[number];
export const appearanceAccentColors = ['#d81b3c', '#6d8cf0', '#7c3aed', '#eab308', '#10b981', '#0ea5e9', '#c2410c'] as const;
export function appearancePreset(id: AppearancePresetId): Appearance {
  switch (id) {
    case 'tiktoolsDark': return tikToolsAppearance('dark');
    case 'tiktoolsLight': return tikToolsAppearance('light');
    case 'default': return defaultAppearance();
    case 'remakeLight': return { ...defaultAppearance(), mode: 'light', accent: '#5b52d6' };
    case 'compact': return { ...defaultAppearance(), density: 'compact' };
    case 'emerald': return { ...defaultAppearance(), accent: '#10b981', radius: 10, surfaces: { app: '#0f1c17', panel: '#16261f', card: '#1d3329', control: '#243d31' }, borderColor: '#3c6b58', borderOpacity: 80, shadow: 'soft' };
    case 'warmLight': return { ...defaultAppearance(), mode: 'light', accent: '#c2410c', radius: 12, surfaces: { app: '#f7f1e8', panel: '#fffaf3', card: '#ffffff', control: '#fff5e8' }, borderColor: '#d9c7b2', borderOpacity: 90, shadow: 'soft' };
    case 'highContrast': return { ...defaultAppearance(), accent: '#facc15', radius: 2, borderWidth: 2, borderColor: '#ffffff', borderOpacity: 70, shadow: 'none', weight: 500 };
  }
}

export function parseAppearance(input: unknown): Appearance {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Configuración inválida');
  const value = input as Record<string, unknown>;
  const defaults = defaultAppearance();
  if (Object.keys(value).some(key => !Object.hasOwn(defaults, key))) throw new Error('Propiedad desconocida');
  const result = { ...defaults, ...value } as Appearance;
  const oneOf = (value: unknown, options: readonly unknown[]) => options.includes(value);
  const number = (value: unknown, min: number, max: number) => typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;
  const color = (value: unknown) => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);
  if (!oneOf(result.mode, ['dark', 'light', 'system']) ||
      !oneOf(result.density, ['compact', 'normal', 'spacious', 'custom']) ||
      !number(result.height, 24, 48) || !number(result.radius, 0, 24) || !color(result.accent) ||
      typeof result.dots !== 'boolean' || typeof result.source !== 'boolean' ||
      !oneOf(result.font, ['sans', 'brand', 'mono', 'serif']) || !number(result.fontSize, 12, 18) ||
      !oneOf(result.weight, [400, 500, 600]) || !number(result.borderWidth, 0, 3) ||
      !(result.borderColor === '' || color(result.borderColor)) || !number(result.borderOpacity, 0, 100) ||
      !oneOf(result.shadow, ['none', 'soft', 'medium', 'raised']) ||
      !oneOf(result.finish, ['flat', 'tactile']) ||
      !oneOf(result.motion, ['none', 'fast', 'normal'])) throw new Error('Valor de apariencia inválido');
  if (!result.surfaces || typeof result.surfaces !== 'object' || Array.isArray(result.surfaces) ||
      Object.entries(result.surfaces).some(([key, value]) => !['app', 'panel', 'card', 'control'].includes(key) || !color(value))) {
    throw new Error('Superficie inválida');
  }
  result.surfaces = { ...result.surfaces };
  if (!compatibleSurfaces(result.surfaces)) throw new Error('Superficies incompatibles');
  return result;
}

type RGB = [number, number, number];
function rgb(hex: string): RGB {
  const value = /^#[\da-f]{6}$/i.test(hex) ? hex : '#6d8cf0';
  return [1, 3, 5].map(index => Number.parseInt(value.slice(index, index + 2), 16)) as RGB;
}
function hex(channels: RGB): string {
  return `#${channels.map(channel => Math.round(channel).toString(16).padStart(2, '0')).join('')}`;
}
function luminance(channels: RGB): number {
  const linear = channels.map(channel => {
    const value = channel / 255;
    return value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4;
  });
  return .2126 * linear[0] + .7152 * linear[1] + .0722 * linear[2];
}
function contrast(a: RGB, b: RGB): number {
  const [lighter, darker] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (lighter + .05) / (darker + .05);
}
function mix(color: RGB, target: number, amount: number): RGB {
  return color.map(channel => Math.round(channel + (target - channel) * amount)) as RGB;
}
function blend(base: RGB, other: RGB, amount: number): RGB {
  return base.map((channel, index) => Math.round(channel + (other[index] - channel) * amount)) as RGB;
}
function readableTone(foreground: RGB, background: RGB, minimum: number): string {
  for (let amount = 0; amount <= 1; amount += .01) {
    const candidate = blend(background, foreground, amount);
    if (contrast(candidate, background) >= minimum) return hex(candidate);
  }
  return hex(foreground);
}
function average(colors: readonly RGB[]): RGB {
  return [0, 1, 2].map(index => colors.reduce((total, color) => total + color[index], 0) / colors.length) as RGB;
}
function readableToneAcross(foreground: RGB, backgrounds: readonly RGB[], minimum: number): string {
  const reference = average(backgrounds);
  for (let amount = 0; amount <= 1; amount += .01) {
    const candidate = blend(reference, foreground, amount);
    if (backgrounds.every(background => contrast(candidate, background) >= minimum)) return hex(candidate);
  }
  return hex(foreground);
}
function commonForeground(backgrounds: readonly RGB[]): { color: RGB; score: number } {
  const black: RGB = [0, 0, 0];
  const white: RGB = [255, 255, 255];
  const blackScore = Math.min(...backgrounds.map(background => contrast(black, background)));
  const whiteScore = Math.min(...backgrounds.map(background => contrast(white, background)));
  return blackScore >= whiteScore ? { color: black, score: blackScore } : { color: white, score: whiteScore };
}
function compatibleSurfaces(surfaces: Appearance['surfaces']): boolean {
  const backgrounds = Object.values(surfaces).map(rgb);
  return !backgrounds.length || commonForeground(backgrounds).score >= 4.5;
}
function readableAccent(color: RGB, panel: RGB): string {
  const target = contrast([255, 255, 255], panel) >= contrast([0, 0, 0], panel) ? 255 : 0;
  for (let amount = 0; amount <= 100; amount++) {
    const candidate = mix(color, target, amount / 100);
    if (contrast(candidate, panel) >= 4.5) return hex(candidate);
  }
  return hex([target, target, target]);
}

export function appearanceTokens(settings: Appearance, theme: 'dark' | 'light' = 'dark'): Record<string, string> {
  const density = {
    compact: { heights: [22, 26, 30], padding: 6, spaces: [2, 3, 4, 6, 9, 12, 16] },
    normal: { heights: [28, 32, 38], padding: 10, spaces: [2, 4, 6, 8, 12, 16, 24] },
    spacious: { heights: [34, 40, 46], padding: 14, spaces: [3, 6, 8, 12, 16, 20, 32] },
    custom: { heights: [Math.max(20, settings.height - 4), settings.height, settings.height + 6], padding: Math.round(settings.height * .3), spaces: [2, 4, 6, 8, 12, 16, 24] },
  }[settings.density];
  const color = rgb(settings.accent);
  const accent = hex(color);
  const onAccent = luminance(color) > .179 ? '#000000' : '#ffffff';
  const contrastTarget = onAccent === '#000000' ? 255 : 0;
  const hover = hex(mix(color, contrastTarget, .12));
  const active = hex(mix(color, contrastTarget, .2));
  const font = { sans: "'Segoe UI', system-ui, sans-serif", brand: "'Public Sans', 'Segoe UI', system-ui, sans-serif", mono: "Consolas, 'Courier New', monospace", serif: "Georgia, serif" }[settings.font];
  const shadow = { none: 'none', soft: '0 2px 6px rgb(0 0 0 / 15%)', medium: '0 4px 14px rgb(0 0 0 / 35%)', raised: '0 8px 24px rgb(0 0 0 / 45%)' }[settings.shadow];
  const durations = { none: [0, 0, 0], fast: [40, 80, 120], normal: [80, 160, 240] }[settings.motion];
  const border = settings.borderColor || (theme === 'dark' ? '#3f4350' : '#c9cfdb');
  const borderRgb = rgb(border);
  const borderStrong = hex(blend(borderRgb, theme === 'dark' ? [255, 255, 255] : [0, 0, 0], theme === 'dark' ? .14 : .17));
  const borderSubtle = hex(blend(borderRgb, theme === 'dark' ? [27, 29, 35] : [255, 255, 255], theme === 'dark' ? .4 : .55));
  const customBorder = Boolean(settings.borderColor) || settings.borderOpacity !== 100;
  const seedSurface = settings.surfaces.panel ?? settings.surfaces.card ?? settings.surfaces.control ?? settings.surfaces.app;
  const seedRgb = seedSurface ? rgb(seedSurface) : null;
  const appSurface = settings.surfaces.app ?? (seedRgb ? hex(seedRgb) : undefined);
  const panelSurface = settings.surfaces.panel ?? (seedRgb ? hex(seedRgb) : undefined);
  const cardSurface = settings.surfaces.card ?? (seedRgb ? hex(blend(seedRgb, [255, 255, 255], .07)) : undefined);
  const controlSurface = settings.surfaces.control ?? (seedRgb ? hex(blend(seedRgb, [255, 255, 255], .14)) : undefined);
  const appRgb = appSurface ? rgb(appSurface) : null;
  const panelRgb = panelSurface ? rgb(panelSurface) : null;
  const cardRgb = cardSurface ? rgb(cardSurface) : null;
  const controlRgb = controlSurface ? rgb(controlSurface) : null;
  const textSurfaces = [appRgb, panelRgb, cardRgb, controlRgb].filter((surface): surface is RGB => Boolean(surface));
  const foreground = textSurfaces.length ? commonForeground(textSurfaces) : null;
  if (foreground && foreground.score < 4.5) throw new Error('Superficies incompatibles');
  const panelForeground = foreground ? hex(foreground.color) : '';
  const panelMuted = foreground ? readableToneAcross(foreground.color, textSurfaces, 7) : '';
  const panelSubtle = foreground ? readableToneAcross(foreground.color, textSurfaces, 4.5) : '';
  const panelDisabled = foreground ? readableToneAcross(foreground.color, textSurfaces, 3) : '';
  const panelForegroundRgb = foreground?.color ?? null;
  const panelHeader = panelRgb && panelForegroundRgb ? hex(blend(panelRgb, panelForegroundRgb, .07)) : '';
  const panelHover = panelRgb && panelForegroundRgb ? hex(blend(panelRgb, panelForegroundRgb, .08)) : '';
  const readable = readableAccent(color, panelRgb ?? rgb(theme === 'dark' ? '#24272e' : '#ffffff'));
  const overlaySurface = cardSurface ?? panelSurface;
  const controlForegroundRgb = controlRgb ? rgb(luminance(controlRgb) < .18 ? '#ffffff' : '#000000') : null;
  const controlHover = controlRgb && controlForegroundRgb ? hex(blend(controlRgb, controlForegroundRgb, .1)) : '';
  const controlActive = controlRgb ? hex(blend(controlRgb, [0, 0, 0], luminance(controlRgb) < .18 ? .22 : .2)) : '';
  const profileBg = hex(blend(color, [255, 255, 255], theme === 'dark' ? .18 : .72));
  const profileBgRgb = rgb(profileBg);
  const profileForegroundRgb = rgb(luminance(profileBgRgb) < .18 ? '#ffffff' : '#000000');
  const profileBar = theme === 'dark' ? hex(blend(color, [255, 255, 255], .55)) : accent;
  const profileMuted = readableTone(profileForegroundRgb, profileBgRgb, 4.5);
  const tactile = settings.finish === 'tactile';
  const buttonSide = hex(blend(borderRgb, [0, 0, 0], theme === 'dark' ? .35 : .2));
  const buttonTokens: Record<string, string> = tactile ? {
    '--button-highlight': theme === 'dark' ? 'rgb(255 255 255 / 16%)' : 'rgb(255 255 255 / 72%)',
    '--button-depth': '3px',
    '--button-depth-active': '1px',
    '--button-side': buttonSide,
    '--button-drop': theme === 'dark' ? '0 10px 16px -10px rgb(0 0 0 / 55%)' : '0 10px 16px -10px rgb(24 32 56 / 18%)',
  } : {};
  return {
    '--control-height-sm': `${density.heights[0]}px`,
    '--control-height-md': `${density.heights[1]}px`,
    '--control-height-lg': `${density.heights[2]}px`,
    '--control-padding-x': `${density.padding}px`,
    ...Object.fromEntries(density.spaces.map((space, index) => [`--space-${index + 1}`, `${space}px`])),
    '--radius-sm': `${settings.radius / 2}px`,
    '--radius-md': `${settings.radius}px`,
    '--radius-lg': `${settings.radius}px`,
    '--focus-ring': '0 0 0 1px var(--color-border-focus)',
    '--color-bg-selected': accent,
    '--color-bg-selected-hover': hover,
    '--color-accent': accent,
    '--color-accent-hover': hover,
    '--color-accent-active': active,
    '--color-text-accent': readable,
    '--color-text-on-accent': onAccent,
    '--color-text-on-selection': onAccent,
    '--color-border-focus': readable,
    '--color-border-selected': accent,
    '--color-profile-active-bg': profileBg,
    '--color-profile-active-border': accent,
    '--color-profile-active-bar': profileBar,
    '--color-profile-active-muted': profileMuted,
    '--font-family': font,
    '--font-size-xs': `${settings.fontSize - 2}px`,
    '--font-size-sm': `${settings.fontSize - 1}px`,
    '--font-size-md': `${settings.fontSize}px`,
    '--font-size-lg': `${settings.fontSize + 2}px`,
    '--font-weight-regular': String(settings.weight),
    '--border-width': `${settings.borderWidth}px`,
    '--color-border': `color-mix(in srgb, ${border} ${settings.borderOpacity}%, transparent)`,
    ...(customBorder ? {
      '--color-border-strong': `color-mix(in srgb, ${borderStrong} ${settings.borderOpacity}%, transparent)`,
      '--color-border-subtle': `color-mix(in srgb, ${borderSubtle} ${settings.borderOpacity}%, transparent)`,
    } : {}),
    '--shadow-popup': shadow,
    ...buttonTokens,
    '--duration-fast': `${durations[0]}ms`,
    '--duration-normal': `${durations[1]}ms`,
    '--duration-slow': `${durations[2]}ms`,
    ...(appSurface ? { '--color-bg-app': appSurface, '--shell': appSurface } : {}),
    ...(panelSurface ? {
      '--color-bg-panel': panelSurface, '--rail': panelSurface, '--stage': panelSurface,
      '--color-bg-panel-header': panelHeader,
      '--color-bg-hover': panelHover,
      '--color-text': panelForeground,
      '--color-text-muted': panelMuted,
      '--color-text-subtle': panelSubtle,
      '--color-text-disabled': panelDisabled,
      '--heading': panelForeground, '--muted': panelMuted,
    } : {}),
    ...(overlaySurface ? { '--color-bg-overlay': overlaySurface } : {}),
    ...(cardSurface ? { '--color-bg-raised': cardSurface, '--color-bg-card': cardSurface, '--surface': cardSurface } : {}),
    ...(controlSurface ? {
      '--color-bg-control': controlSurface, '--color-bg-field': controlSurface,
      '--color-bg-control-hover': controlHover, '--color-bg-control-active': controlActive,
    } : {}),
  };
}

const DERIVED_APPEARANCE_TOKENS = [
  '--color-profile-active-bg', '--color-profile-active-border', '--color-profile-active-bar', '--color-profile-active-muted',
  '--color-border-strong', '--color-border-subtle',
  '--color-bg-panel-header', '--color-bg-hover', '--color-bg-overlay',
  '--color-bg-control-hover', '--color-bg-control-active',
  '--color-text-subtle', '--color-text-disabled',
] as const;

function serializeAppearance(tokens: Record<string, string>, settings: Appearance, theme: 'dark' | 'light'): string {
  return `/* remake-theme:${JSON.stringify({ theme, settings })} */\n` +
    Object.entries(tokens).map(([key, value]) => `${key}: ${value};`).join('\n');
}

function legacyAppearanceTokens(settings: Appearance, theme: 'dark' | 'light'): Record<string, string> {
  const tokens = { ...appearanceTokens(settings, theme) };
  for (const key of DERIVED_APPEARANCE_TOKENS) delete tokens[key];
  if (settings.surfaces.panel) {
    const foreground = luminance(rgb(settings.surfaces.panel)) < .18 ? '#ffffff' : '#000000';
    tokens['--color-text-muted'] = foreground;
    tokens['--heading'] = foreground;
    tokens['--muted'] = foreground;
  }
  return tokens;
}

export function exportAppearanceCss(settings: Appearance, theme: 'dark' | 'light'): string {
  const safe = parseAppearance(settings);
  return serializeAppearance(appearanceTokens(safe, theme), safe, theme);
}

export function importAppearanceCss(css: string): Appearance {
  const match = /^\/\* remake-theme:(\{[^\n]*\}) \*\/\n/.exec(css);
  if (!match) throw new Error('CSS de apariencia no reconocido');
  const data = JSON.parse(match[1]) as { theme?: unknown; settings?: unknown };
  if (data.theme !== 'dark' && data.theme !== 'light') throw new Error('Tema inválido');
  const theme = data.theme;
  const settings = parseAppearance(data.settings);
  const current = appearanceTokens(settings, theme);
  const legacy = legacyAppearanceTokens(settings, theme);
  const withoutSelection = (tokens: Record<string, string>) => {
    const { '--color-text-on-selection': _selection, ...rest } = tokens;
    return rest;
  };
  const accepted = new Set([
    serializeAppearance(current, settings, theme),
    serializeAppearance(withoutSelection(current), settings, theme),
    serializeAppearance(legacy, settings, theme),
    serializeAppearance(withoutSelection(legacy), settings, theme),
  ]);
  if (!accepted.has(css.trim())) throw new Error('CSS de apariencia modificado');
  return settings;
}
