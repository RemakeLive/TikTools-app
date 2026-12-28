<script setup lang="ts">
import { appAppearanceTokens, themeAppearance, type AppThemePreset } from '@/shared/lib/app-appearance.ts';
import { systemTheme } from '@/shared/lib/app-theme.ts';

defineProps<{ preset: AppThemePreset; split?: AppThemePreset }>();

// The three original presets predate generated tokens and still use the
// app's original light/dark palette. All other samples use Remake UI tokens.
function palette(preset: AppThemePreset) {
  const mode = themeAppearance(preset)?.mode ?? preset;
  const light = mode === 'light' || (mode === 'system' && systemTheme() === 'light');
  const tokens = appAppearanceTokens(preset, 'default', light ? 'light' : 'dark');
  return {
    '--preview-bg': tokens['--color-bg-app'] ?? (light ? '#f5f6f8' : '#1b1d23'),
    '--preview-panel': tokens['--color-bg-panel'] ?? (light ? '#ffffff' : '#25272f'),
    '--preview-ink': tokens['--color-text'] ?? (light ? '#1d2230' : '#f2f3f5'),
    '--preview-accent': tokens['--color-accent'] ?? '#2a4ab4',
  };
}
</script>

<template>
  <span class="appearance-sample" aria-hidden="true">
    <span :style="palette(preset)" />
    <span v-if="split" :style="palette(split)" />
  </span>
</template>
