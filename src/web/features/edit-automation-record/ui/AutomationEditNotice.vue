<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { notifyApp } from '@/app/model/app-notifications.ts';
import { useI18n } from 'vue-i18n';
import type { AutomationEdit } from '../model/automation-editor.ts';
import BaseNotification from '@/shared/ui/notification/BaseNotification.vue';

const props = defineProps<{ edit: AutomationEdit | null; hostChanged: boolean; memory: boolean }>();
const { t } = useI18n();

type Tone = 'error' | 'warning' | 'info' | 'ok';
watch(() => props.edit?.autoResolved, (resolved) => {
  if (resolved) notifyApp({ message: t('automations.conflict.autoResolved'), tone: 'ok', timeoutMs: 5000 });
}, { immediate: true });
const notice = computed<{ key: string; message: string; tone: Tone } | null>(() => {
  const edit = props.edit;
  if (!edit) return null;
  if (edit.busy) return { key: 'waiting', message: t('automations.conflict.waiting'), tone: 'info' };
  if (edit.reviewRequired) {
    const base = t(edit.failure === 'unconfirmed' ? 'automations.conflict.unconfirmed' : 'automations.conflict.changed');
    return { key: `review:${edit.failure ?? 'changed'}`, message: edit.message ? `${base} ${edit.message}` : base, tone: 'error' };
  }
  if (edit.revision === undefined) return { key: 'revision', message: t('automations.conflict.missingRevision'), tone: 'error' };
  if (props.hostChanged) return { key: 'host', message: t('automations.conflict.hostChanged'), tone: 'warning' };
  if (props.memory) return { key: 'memory', message: t('automations.conflict.memoryLead'), tone: 'info' };
  return null;
});
const dismissed = ref(false);
watch(() => notice.value?.key, () => { dismissed.value = false; });
</script>

<template>
  <BaseNotification
    v-if="notice && !dismissed"
    class="automation-edit-notice__toast"
    :tone="notice.tone"
    :message="notice.message"
    @dismiss="dismissed = true"
  />
</template>
