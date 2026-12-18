<script setup lang="ts">
import { TagsInput } from '@remakelive/ui/advanced';

const props = defineProps<{
  placeholder?: string;
  disabled?: boolean;
}>();

const model = defineModel<string[]>({ default: () => [] });
</script>

<template>
  <TagsInput v-bind="props" v-model="model" />
</template>
