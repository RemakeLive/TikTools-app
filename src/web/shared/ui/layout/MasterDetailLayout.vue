<script setup lang="ts">
import { MasterDetailLayout } from '@remakelive/ui/advanced';

const props = withDefaults(defineProps<{
  narrow: boolean;
  detailOpen: boolean;
  backLabel: string;
  detailTitle?: string;
  min?: number;
  max?: number;
}>(), { detailTitle: '', min: 240, max: 900 });

const size = defineModel<number>('size', { default: 300 });

const emit = defineEmits<{ back: [] }>();

const Layout = MasterDetailLayout;
</script>

<template>
  <Layout v-bind="props" v-model:size="size" @back="emit('back')">
    <template v-if="$slots.master" #master><slot name="master" /></template>
    <template v-if="$slots['detail-actions']" #detail-actions><slot name="detail-actions" /></template>
    <template v-if="$slots.detail" #detail><slot name="detail" /></template>
  </Layout>
</template>
