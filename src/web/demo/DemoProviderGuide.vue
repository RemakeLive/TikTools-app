<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import IconArrowUpRight from '@/shared/ui/icon/icons/IconArrowUpRight.vue';

const { t, locale } = useI18n();
</script>

<template>
  <div class="flex flex-wrap items-center gap-[var(--space-2)] text-[length:var(--font-size-sm)]">
    <span class="text-[color:var(--color-text-muted)]">{{ t('providers.demoHint') }}</span>
    <a
      class="inline-flex items-center gap-[var(--space-1)] underline"
      :href="`../${locale}/user/live/connections.html#providers`"
      target="_blank"
      rel="noopener noreferrer"
    >{{ t('providers.demoGuide') }} <IconArrowUpRight :size="14" aria-hidden="true" /></a>
  </div>
</template>
