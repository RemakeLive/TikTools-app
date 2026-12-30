<script setup lang="ts">
import { useTemplateRef } from 'vue';
import IconSearch from '../icon/icons/IconSearch.vue';
import BaseTextField from './BaseTextField.vue';

defineProps<{ label: string }>();
const model = defineModel<string>({ required: true });
const field = useTemplateRef('field');
defineExpose({ focus: () => field.value?.focus(), select: () => field.value?.select() });
</script>

<template>
  <BaseTextField
    ref="field"
    v-model="model"
    type="search"
    :placeholder="label"
    :aria-label="label"
  >
    <template #prefix>
      <IconSearch />
    </template>
  </BaseTextField>
</template>
