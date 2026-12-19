<script setup lang="ts">
import { LanguageSwitcher } from '@remakelive/ui/advanced';
import { computed } from 'vue';
import { isLocale, localeNames, supportedLocales, type Locale } from '@/shared/i18n/supported-locales.ts';

const props = withDefaults(defineProps<{
  locale: Locale;
  locales?: readonly Locale[];
  label: string;
  variant?: 'links' | 'select';
  hrefFor?: (locale: Locale) => string;
}>(), { locales: () => supportedLocales, variant: 'links', hrefFor: undefined });

const emit = defineEmits<{ change: [locale: Locale] }>();

// Only pass a URL resolver for navigation. Without one the library renders buttons.
const resolveHref = computed(() => {
  const resolve = props.hrefFor;
  if (!resolve) return undefined;
  return (code: string) => isLocale(code) ? resolve(code) : '';
});

function onChange(code: string): void {
  if (isLocale(code) && props.locales.includes(code)) emit('change', code);
}
</script>

<template>
  <LanguageSwitcher
    class="language-switcher"
    :class="`language-switcher--${variant}`"
    :locale="locale"
    :locales="locales"
    :names="localeNames"
    :label="label"
    :variant="variant"
    :href-for="resolveHref"
    @update:locale="onChange"
  />
</template>
