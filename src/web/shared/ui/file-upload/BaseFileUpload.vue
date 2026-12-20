<script setup lang="ts">
import { FileUpload } from '@remakelive/ui/advanced';

const props = withDefaults(defineProps<{
  label: string;
  hint: string;
  accept: string;
  maxBytes: number;
  disabled?: boolean;
}>(), { disabled: false });

const file = defineModel<File | null>({ default: null });

const emit = defineEmits<{ error: [message: string] }>();
</script>

<template>
  <FileUpload v-bind="props" v-model="file" @error="emit('error', $event)" />
</template>
