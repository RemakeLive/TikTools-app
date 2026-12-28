<script setup lang="ts">
import { computed } from 'vue';
import { accents, durations, type AlertRule } from '@tiktools/stage-alerts';
import BaseSegmented from '@/shared/ui/segmented/BaseSegmented.vue';
import type { StageCopy } from './stage-copy.ts';

const props = defineProps<{ text: StageCopy; busy: boolean }>();
const accent = defineModel<AlertRule['accent']>('accent', { required: true });
const seconds = defineModel<AlertRule['seconds']>('seconds', { required: true });
const colors = computed(() => accents.map(value => ({ value, label: props.text[value] })));
const times = durations.map(value => ({ value, label: value + ' s' }));
</script>

<template>
  <div class="web-stage__appearance">
    <div>
      <span>{{ text.color }}</span>
      <BaseSegmented v-model="accent" :aria-label="text.color" :options="colors" :disabled="busy" />
    </div>
    <div>
      <span>{{ text.duration }}</span>
      <BaseSegmented v-model="seconds" :aria-label="text.duration" :options="times" :disabled="busy" />
    </div>
  </div>
</template>
