<script setup lang="ts">
import { SettingsRow } from '@remakelive/ui';

const Row = SettingsRow;
const props = defineProps<{ label: string; description?: string; for?: string; toggle?: boolean }>();
</script>

<template>
  <Row v-bind="props">
    <template v-if="$slots.status" #status>
      <slot name="status" />
    </template>
    <template v-if="$slots.default" #default>
      <slot />
    </template>
    <template v-if="$slots.details" #details>
      <slot name="details" />
    </template>
  </Row>
</template>
