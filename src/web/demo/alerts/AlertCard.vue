<script setup lang="ts">
import IconGift from '@/shared/ui/icon/icons/IconGift.vue';
import IconHeart from '@/shared/ui/icon/icons/IconHeart.vue';
import type { DemoLocale } from '../scenarios.ts';
import { alertCopy } from './copy.ts';
import type { StyledAlert } from './settings.ts';

defineProps<{ alert: StyledAlert; locale: DemoLocale }>();
</script>

<template>
  <div class="demo-alert-card" :data-accent="alert.accent" role="status">
    <span aria-hidden="true"><IconGift v-if="alert.kind === 'gift'" /><IconHeart v-else /></span>
    <div>
      <small>{{ alertCopy[locale][alert.kind] }}</small>
      <strong>{{ alert.text }}</strong>
    </div>
  </div>
</template>
