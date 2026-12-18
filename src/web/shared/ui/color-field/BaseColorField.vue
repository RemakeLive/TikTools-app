<script setup lang="ts">
import { ColorField } from '@remakelive/ui';

defineOptions({ inheritAttrs: false });

const props = defineProps<{
  disabled?: boolean;
}>();

const model = defineModel<string>({ default: '#000000' });
</script>

<template>
  <ColorField v-bind="{ ...$attrs, ...props }" v-model="model" />
</template>
