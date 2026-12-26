<script setup lang="ts">
import { useTemplateRef, watchPostEffect } from 'vue';
import IconChat from '@/shared/ui/icon/icons/IconChat.vue';
import IconGift from '@/shared/ui/icon/icons/IconGift.vue';
import IconHeart from '@/shared/ui/icon/icons/IconHeart.vue';
import type { DemoLocale } from '../scenarios.ts';
import { alertCopy } from './copy.ts';
import { playStage, type StyledAlert } from './settings.ts';

const props = defineProps<{ alert: StyledAlert; locale: DemoLocale; still?: boolean }>();
const card = useTemplateRef<HTMLElement>('card');
watchPostEffect(cleanup => {
  if (card.value) cleanup(playStage(card.value, props.alert, props.still));
});
</script>

<template>
  <div ref="card" class="demo-alert-card" :data-accent="alert.accent" role="status">
    <span v-if="alert.badge" aria-hidden="true">
      <IconGift v-if="alert.kind === 'gift'" />
      <IconChat v-else-if="alert.kind === 'chat'" />
      <IconHeart v-else />
    </span>
    <div>
      <small v-if="alert.badge">{{ alertCopy[locale][alert.kind] }}</small>
      <strong>{{ alert.text }}</strong>
    </div>
  </div>
</template>
