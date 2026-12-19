<script setup lang="ts">
import { ProgressToast, type ProgressToastState } from '@remakelive/ui/advanced';
import { useI18n } from 'vue-i18n';
import type { HostMessage } from '../../../../shared/messages.ts';

type PluginProgress = Extract<HostMessage, { type: 'plugin-progress' }>;

defineProps<{ progress: PluginProgress }>();
const emit = defineEmits<{ dismiss: [] }>();
const { t } = useI18n();

const states = {
  downloading: 'running',
  loading: 'running',
  ready: 'success',
  failed: 'error',
} satisfies Record<PluginProgress['state'], ProgressToastState>;
</script>

<template>
  <ProgressToast
    class="plugin-progress"
    :class="`plugin-progress--${progress.state}`"
    :label="progress.pluginId"
    :state="states[progress.state]"
    :state-label="t(`plugins.progress.${progress.state}`)"
    :progress="progress.progress"
    :message="progress.message"
    @dismiss="emit('dismiss')"
  />
</template>
