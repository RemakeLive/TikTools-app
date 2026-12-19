<script setup lang="ts">
import { CompactSelect } from '@remakelive/ui';
</script>

<template>
  <CompactSelect
    ariaLabel="Kind"
    model-value="a"
    :options="[{ value: 'a', label: 'A' }]"
  />
</template>
