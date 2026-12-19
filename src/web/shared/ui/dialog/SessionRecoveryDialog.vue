<script setup lang="ts">
import { SessionRecoveryDialog } from '@remakelive/ui/advanced';
import { computed, inject, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { sessionRecoveryKey } from '@/shared/api/session-recovery.ts';

const recovery = inject(sessionRecoveryKey, null);
const { t } = useI18n();
const dismissed = ref(false);

const expired = computed(() => recovery?.state.value === 'expired');
const state = computed(() => recovery?.state.value ?? 'ok');
watch(state, () => { dismissed.value = false; });

const open = computed({
  get: () => !!recovery && !dismissed.value && (expired.value || state.value === 'unavailable'),
  set: (value: boolean) => { if (!value) dismissed.value = true; },
});
const busy = computed(() => recovery?.busy.value === true);

function retry(): void { void recovery?.retryNow(); }
function pair(): void {
  if (!recovery) return;
  // The adapter serves the pair page for any unauthenticated navigation, and
  // the remote host serves its join page. Both start a fresh pairing.
  location.assign(recovery.pairUrl);
}
</script>

<template>
  <SessionRecoveryDialog
    v-if="recovery"
    v-model:open="open"
    :state="expired ? 'expired' : 'unavailable'"
    :busy="busy"
    :title="expired ? t('sessionRecovery.expiredTitle') : t('sessionRecovery.unavailableTitle')"
    :message="expired ? t('sessionRecovery.expiredMessage') : t('sessionRecovery.unavailableMessage')"
    :pair-label="t('sessionRecovery.pair')"
    :retry-label="busy ? t('sessionRecovery.reconnecting') : t('sessionRecovery.retry')"
    @pair="pair"
    @retry="retry"
  />
</template>
