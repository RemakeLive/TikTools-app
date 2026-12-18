<script setup lang="ts">
import { FormRow } from '@remakelive/ui';

const props = defineProps<{
  label: string;
  for?: string;
  hint?: string;
  error?: string;
  required?: boolean;
  stacked?: boolean;
  group?: boolean;
}>();
</script>

<template>
  <FormRow v-bind="props" v-slot="{ controlAttrs }">
    <slot :control-attrs="controlAttrs" />
  </FormRow>
</template>
