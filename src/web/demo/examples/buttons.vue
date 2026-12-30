<script setup lang="ts">
defineOptions({ name: "ButtonsExample" });
import { ref } from 'vue';
import { useExample } from './use-example.ts';
const props = withDefaults(defineProps<{ state?: string; locale?: string }>(), { state: 'normal', locale: 'en' });
const { t, disabled } = useExample(props);
import BaseButton from '@/shared/ui/button/BaseButton.vue';
const count = ref(0);
</script>
<template>
  <div class="component-example" :data-state="props.state"><BaseButton :disabled="disabled" @click="count++">{{ props.state === 'loading' ? t.loading : props.state === 'long' ? t.long : t.action }} · {{ count }}</BaseButton></div>
</template>
<style scoped>
.component-example { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; min-width: 0; padding: 12px; }
.component-example > :deep(*) { max-width: 100%; }
</style>
