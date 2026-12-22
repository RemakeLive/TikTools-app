<script setup lang="ts">
import { CompactSelect } from '@remakelive/ui';
import BaseCompactSelect from '@/shared/ui/combo-box/BaseCompactSelect.vue';
</script>

<template>
  <CompactSelect
    ariaLabel="Kind"
    model-value="a"
    :options="[{ value: 'a', label: 'A' }]"
  />
  <BaseCompactSelect
    ariaLabel="Kind"
    model-value="a"
    :options="[{ value: 'a', label: 'A' }]"
  />
</template>
