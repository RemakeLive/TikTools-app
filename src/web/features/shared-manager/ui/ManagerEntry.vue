<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { NATIVE_MANAGER_ORIGINS, validateManagerOrigins } from '@remakelive/manager/contract/v1';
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
let session: AbortController | undefined;
const receive = createManagerFrameHost(useManagerAdapter(() => automation.behavior, () => session?.signal));
const frame = useTemplateRef<HTMLIFrameElement>('frame');
const open = ref(false);
const nonce = ref('');
const configuredUrl = new URL(props.url, window.location.href);
const isolatedHttp = configuredUrl.protocol === 'http:' && configuredUrl.hostname === '127.0.0.1' &&
  window.location.hostname === 'localhost';
const isolatedNative = configuredUrl.href === `${NATIVE_MANAGER_ORIGINS.frame}/index.html` &&
  window.origin === NATIVE_MANAGER_ORIGINS.parent;
const isolated = isolatedHttp || isolatedNative;
const replyOrigin = isolatedNative ? NATIVE_MANAGER_ORIGINS.frame : isolatedHttp ? configuredUrl.origin : 'null';
if (isolated) validateManagerOrigins(window.origin, replyOrigin);
const sandbox = isolated ? 'allow-scripts allow-same-origin' : 'allow-scripts';
const src = computed(() => {
  const url = new URL(configuredUrl);
  if (!isolated) url.hash = new URLSearchParams({ nonce: nonce.value }).toString();
  return url.href;
});

function launch(): void {
  nonce.value = newManagerNonce();
  session = new AbortController();
  open.value = true;
}

function disposeSession(): void {
  session?.abort();
  session = undefined;
  nonce.value = '';
}

watch(open, value => {
  if (!value) disposeSession();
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
    opaque: !isolated,
    reply(response) {
      // A sandboxed frame has an opaque origin, so postMessage requires '*'.
      // Address only the captured window, and discard replies after dismissal.
      if (active()) source.postMessage(response, isolated ? replyOrigin : '*');
    },
    close() {
      if (active()) open.value = false;
    },
  });
}

onMounted(() => window.addEventListener('message', onMessage));
onBeforeUnmount(() => {
  window.removeEventListener('message', onMessage);
  disposeSession();
});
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
