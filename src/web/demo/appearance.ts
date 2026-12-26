import { applyAppAppearance, loadStoredAppAppearance, systemTheme, type AppTheme } from '@/shared/lib/app-theme.ts';

/** The host chooses the palette for embeds; standalone sessions can save their own. */
export function installDemoAppearance(initialTheme: AppTheme | undefined, customizable: boolean) {
  let hostTheme = initialTheme;
  function apply() {
    const saved = customizable ? loadStoredAppAppearance() : undefined;
    const mode = hostTheme ?? systemTheme();
    applyAppAppearance(saved ?? { preset: mode === 'light' ? 'tiktoolsLight' : 'tiktoolsDark', accent: 'default' });
  }
  const media = window.matchMedia('(prefers-color-scheme: light)');
  function onSystemChange() {
    if (!hostTheme && (!customizable || !loadStoredAppAppearance())) apply();
  }
  media.addEventListener('change', onSystemChange);
  apply();
  return {
    setHostTheme(theme: AppTheme) {
      hostTheme = theme;
      apply();
    },
    dispose: () => media.removeEventListener('change', onSystemChange),
  };
}
