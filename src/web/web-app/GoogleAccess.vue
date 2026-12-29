<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount } from 'vue';
import { isPlainRecord } from '@/shared/api/control-wire.ts';
import type { Locale } from '@/shared/i18n/supported-locales.ts';
import { accessCopy } from '@/features/cloud-account/model/access-copy.ts';
import BaseButton from '@/shared/ui/button/BaseButton.vue';
import type { GoogleChallenge } from './api/backend-client.ts';

const props = defineProps<{
  locale: Locale;
  retryAfterMs?: number;
  busy: boolean;
  challenge: (signal: AbortSignal) => Promise<GoogleChallenge>;
  authenticate: (credential: string, nonce: string) => Promise<void>;
}>();
const frame = ref<HTMLIFrameElement>();
const current = ref<GoogleChallenge>();
const generation = ref(0);
const retry = ref(false);
const rendered = ref(false);
const source = new URL('./google.html', document.baseURI).href;
let attempt: AbortController | undefined;
let timeout: number | undefined;

let frameReady = false;
let refreshed = false;

function clear() {
  frameReady = false;
  attempt?.abort();
  window.clearTimeout(timeout);
  current.value = undefined;
  rendered.value = false;
}

function unavailable() {
  clear();
  retry.value = true;
}

function expire() {
  // A custom expiry belongs to account deletion, which requires explicit retry.
  if (props.retryAfterMs !== undefined || refreshed || props.busy || document.hidden) return unavailable();
  refreshed = true;
  void start();
}

async function start() {
  clear();
  if (attempt) generation.value++;
  retry.value = false;
  const controller = new AbortController();
  attempt = controller;
  timeout = window.setTimeout(unavailable, 15_000);
  try {
    const challenge = await props.challenge(controller.signal);
    if (controller.signal.aborted) return;
    current.value = challenge;
    initialize();
  } catch {
    if (!controller.signal.aborted) unavailable();
  }
}

function initialize() {
  if (!frameReady || !current.value) return;
  frame.value?.contentWindow?.postMessage({
    type: 'studio:google-init', ...current.value, locale: props.locale,
    dark: document.documentElement.dataset.theme === 'dark',
  }, location.origin);
}

async function receive(event: MessageEvent<unknown>) {
  if (!frame.value || event.origin !== location.origin
    || event.source !== frame.value.contentWindow || !isPlainRecord(event.data)) return;
  const { type, credential } = event.data;
  if (type === 'studio:google-error') return unavailable();
  if (type === 'studio:google-ready') {
    frameReady = true;
    return initialize();
  }
  if (!current.value) return;
  if (type === 'studio:google-rendered' && !rendered.value) {
    window.clearTimeout(timeout);
    rendered.value = true;
    timeout = window.setTimeout(expire, props.retryAfterMs ?? 270_000);
    return;
  }
  if (props.busy || type !== 'studio:google-id' || typeof credential !== 'string' || !credential) return;
  const { nonce } = current.value;
  clear();
  retry.value = true;
  await props.authenticate(credential, nonce);
}

onMounted(() => {
  window.addEventListener('message', receive);
  void start();
});
onBeforeUnmount(() => {
  clear();
  window.removeEventListener('message', receive);
});
</script>

<template>
  <div class="web-google" :aria-busy="busy || (!rendered && !retry)">
    <progress v-if="!rendered && !retry" aria-label="Google" />
    <iframe
      v-if="!retry" ref="frame" :key="generation" :inert="busy || !rendered" :class="{ 'web-google__ready': rendered }" title="Google"
      allow="identity-credentials-get" :src="source"
    />
    <BaseButton v-else-if="retry" :disabled="busy" @click="start">{{ accessCopy[locale].retryGoogle }}</BaseButton>
  </div>
</template>
