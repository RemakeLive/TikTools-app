<template>
  <RouterView v-slot="{ Component }">
    <component :is="Component">
      <template v-if="$slots.plugin" #plugin><slot name="plugin" /></template>
    </component>
  </RouterView>
  <SessionRecoveryDialog />
</template>

<script setup lang="ts">
import SessionRecoveryDialog from '@/shared/ui/dialog/SessionRecoveryDialog.vue';

</script>
