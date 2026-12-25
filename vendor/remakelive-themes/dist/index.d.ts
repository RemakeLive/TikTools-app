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
export declare const defaultAppearance: () => Appearance;
export declare const tikToolsAppearance: (mode?: "dark" | "light") => Appearance;
/** The catalog and consumers share one set of named appearance presets. */
export declare const appearancePresetIds: readonly ["tiktoolsDark", "tiktoolsLight", "default", "remakeLight", "compact", "emerald", "warmLight", "highContrast", "midnight", "graphite", "ocean", "violetNight", "rosewood", "forest", "ember", "terminal", "paper", "porcelain", "mint", "lavender", "roseQuartz", "sandstone", "steel", "highContrastLight"];
export type AppearancePresetId = typeof appearancePresetIds[number];
export declare const appearanceAccentColors: readonly ["#d81b3c", "#6d8cf0", "#7c3aed", "#eab308", "#10b981", "#0ea5e9", "#c2410c"];
export declare function appearancePreset(id: AppearancePresetId): Appearance;
export declare function parseAppearance(input: unknown): Appearance;
export declare function appearanceTokens(settings: Appearance, theme?: 'dark' | 'light'): Record<string, string>;
export declare function exportAppearanceCss(settings: Appearance, theme: 'dark' | 'light'): string;
export declare function importAppearanceCss(css: string): Appearance;
