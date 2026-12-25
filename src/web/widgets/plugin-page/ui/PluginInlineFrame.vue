<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import {
  PluginWebviewHost,
  type BrokerBackend,
  type BrokerEvent,
  type BrokerResponse,
} from '@/entities/plugin/api/plugin-webview-host.ts';
import { useLocaleStore } from '@/shared/i18n/locale-store.ts';
import BaseEmptyState from '@/shared/ui/empty-state/BaseEmptyState.vue';

const localeStore = useLocaleStore();
const { t } = useI18n();

/**
 * Watches host-emitted topics for plugin frames. `host.locale` follows the
 * frontend locale store; `host.theme` observes the document theme attribute
 * so frames track changes to the app's theme.
 */
function watchHost(topic: string, listener: (data: unknown) => void): () => void {
  if (topic === 'host.locale') {
    return watch(
      () => localeStore.locale,
      (next) => listener(next),
    );
  }
  if (topic === 'host.theme') {
    const observer = new MutationObserver(() => {
      listener(document.documentElement.dataset.theme ?? 'dark');
    });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => observer.disconnect();
  }
  // Other host topics (tour starts) are pushed, never watched: the
  // subscription only registers the topic so pushEvent delivers it.
  return () => undefined;
}

const props = defineProps<{
  pluginId: string;
  src: string;
  backend: BrokerBackend;
  subscribeTopic?: (topic: string, listener: (data: unknown) => void) => () => void;
}>();

const frame = useTemplateRef('frame');
const loading = ref(true);
let host: PluginWebviewHost | null = null;
let retired = false;

function disposeHost(): void {
  host?.dispose();
  host = null;
}

function mountHost(): void {
  disposeHost();
  const element = frame.value;
  const target = element?.contentWindow;
  if (!target || retired) return;
  const broker = new PluginWebviewHost(target, {
    pluginId: props.pluginId,
    backend: props.backend,
    postToFrame: (envelope: BrokerResponse | BrokerEvent) => {
      // The sandbox deliberately omits allow-same-origin. Browsers require
      // '*' for this opaque destination. Never retarget an old response.
      if (broker === host && target === frame.value?.contentWindow) target.postMessage(envelope, '*');
    },
    subscribeTopic: props.subscribeTopic,
    watchHost,
  });
  host = broker;
}

function onMessage(event: MessageEvent): void {
  if (!host || event.origin !== 'null' || !event.source || event.source !== frame.value?.contentWindow) return;
  void host.handleFrameMessage(event.data, event.source);
}

function onFrameLoad(): void {
  // A WindowProxy survives navigation. Only the initial document may use
  // this broker. The parent mounts a new keyed frame for explicit reloads.
  if (!loading.value) {
    retired = true;
    disposeHost();
    return;
  }
  loading.value = false;
}

watch([() => props.src, () => props.pluginId, () => props.backend], () => {
  mountHost();
});

onMounted(() => {
  window.addEventListener('message', onMessage);
  mountHost();
});

onBeforeUnmount(() => {
  window.removeEventListener('message', onMessage);
  disposeHost();
});
</script>

<template>
  <BaseEmptyState
    v-if="loading"
    :title="t('plugins.page.loading')"
  />
  <iframe
    v-show="!loading"
    ref="frame"
    class="plugin-frame"
    :title="pluginId"
    :src="src"
    sandbox="allow-scripts allow-forms allow-popups allow-top-navigation-to-custom-protocols"
    referrerpolicy="no-referrer"
    @load="onFrameLoad"
  />
</template>
