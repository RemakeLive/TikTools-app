<template>
  <RouterView />
  <SessionRecoveryDialog />
  <PluginWelcome v-if="recommendation" :recommendation="recommendation" />
</template>

<script setup lang="ts">
import { inject } from 'vue';
import { recommendationKey } from '@/entities/plugin/lib/recommendation.ts';
import PluginWelcome from './layout/PluginWelcome.vue';
import SessionRecoveryDialog from '@/shared/ui/dialog/SessionRecoveryDialog.vue';

const recommendation = inject(recommendationKey, null);
</script>
