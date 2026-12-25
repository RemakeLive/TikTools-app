<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useAutomationStore } from '@/entities/automation/model/automation-store.ts';
import { createManagerFrameHost } from '../model/frame-host.ts';
import { useManagerAdapter } from '../model/manager-entries.ts';
import BaseButton from '@/shared/ui/button/BaseButton.vue';
import BaseDialog from '@/shared/ui/dialog/BaseDialog.vue';
import { newManagerNonce, trustedFrameMessage } from '../model/frame-boundary.ts';

const props = defineProps<{
  /** Provided by the build entry. A Manager request cannot change the frame URL. */
  url: string;
}>();

const { t } = useI18n();
const automation = useAutomationStore();
const receive = createManagerFrameHost(useManagerAdapter(() => automation.behavior));
const frame = useTemplateRef<HTMLIFrameElement>('frame');
const open = ref(false);
const nonce = ref('');
const configuredUrl = new URL(props.url, window.location.href);
const isolatedHttp = configuredUrl.protocol === 'http:' && configuredUrl.hostname === '127.0.0.1' &&
  configuredUrl.origin !== window.location.origin;
const replyOrigin = isolatedHttp ? configuredUrl.origin : 'null';
const sandbox = isolatedHttp ? 'allow-scripts allow-same-origin' : 'allow-scripts';
const src = computed(() => {
  const url = new URL(configuredUrl);
  if (!isolatedHttp) url.hash = new URLSearchParams({ nonce: nonce.value }).toString();
  return url.href;
});

function launch(): void {
  nonce.value = newManagerNonce();
  open.value = true;
}

watch(open, value => {
  if (!value) nonce.value = '';
}, { flush: 'sync' });

function onMessage(event: MessageEvent): void {
  if (!open.value) return;
  const source = frame.value?.contentWindow;
  const message = trustedFrameMessage(event, frame.value, replyOrigin);
  if (!source || !message) return;
  const current = nonce.value;
  const active = () => open.value && nonce.value === current;
  void receive(message, {
    id: current,
    opaque: !isolatedHttp,
    reply(response) {
      // A sandboxed frame has an opaque origin, so postMessage requires '*'.
      // Address only the captured window, and discard replies after dismissal.
      if (active()) source.postMessage(response, isolatedHttp ? replyOrigin : '*');
    },
    close() {
      if (active()) open.value = false;
    },
  });
}

onMounted(() => window.addEventListener('message', onMessage));
onBeforeUnmount(() => window.removeEventListener('message', onMessage));
</script>

<template>
  <BaseButton aria-haspopup="dialog" @click="launch">{{ t('manager.title') }}</BaseButton>
  <BaseDialog v-model:open="open" :title="t('manager.title')" :width="920" mobile-fullscreen>
    <iframe
      v-if="open"
      :key="nonce"
      ref="frame"
      :src="src"
      :title="t('manager.title')"
      class="manager-frame"
      :sandbox="sandbox"
      referrerpolicy="no-referrer"
    />
    <template #footer>
      <BaseButton @click="open = false">{{ t('common.close') }}</BaseButton>
    </template>
  </BaseDialog>
</template>
