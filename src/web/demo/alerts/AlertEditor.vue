<script setup lang="ts">
import { onBeforeUnmount, useTemplateRef, watch } from 'vue';
import { pluginId } from '@tiktools/stage-alerts';
import type { BrokerBackend } from '@/entities/plugin/api/plugin-webview-host.ts';
import BaseDialog from '@/shared/ui/dialog/BaseDialog.vue';
import type { DemoLocale } from '../scenarios.ts';
import { downloadStage } from './export.ts';
import { alertCopy } from './copy.ts';
import { parseSettings, type StyledAlert } from './settings.ts';

const props = defineProps<{
  locale: DemoLocale;
  backend: Pick<BrokerBackend, 'getSettings' | 'setSettings'>;
  html: string;
  allowExport: boolean;
  alert: StyledAlert | null;
}>();
const emit = defineEmits<{ close: [] }>();
const frame = useTemplateRef<HTMLIFrameElement>('frame');
const controller = new AbortController();
let port: MessagePort | undefined;

function attach(event: MessageEvent) {
  const source = frame.value?.contentWindow;
  if (!source || event.source !== source || event.origin !== 'null'
    || event.data !== 'stage-ready' || event.ports.length !== 1 || port) return;
  const channel = port = event.ports[0];
  if (!channel) return;
  // The channel is unique to this editor instance and revoked on unmount.
  let lastId = 0;
  channel.onmessage = async ({ data, ports }) => {
    if (ports.length || controller.signal.aborted || channel !== port || source !== frame.value?.contentWindow) return;
    if (data?.method === 'close') return emit('close');
    const id = data?.id;
    if (!Number.isSafeInteger(id) || id <= lastId) return;
    lastId = id;
    try {
      if (data.method === 'export') {
        channel.postMessage({ id, ok: props.allowExport && downloadStage(data) });
        return;
      }
      const signal = controller.signal;
      if (data.method === 'set' && typeof data.scene === 'string' && data.scene.length <= 65536) {
        const scene = parseSettings(JSON.parse(data.scene));
        if (!scene) throw new Error('Invalid Stage document');
        await props.backend.setSettings(scene, signal);
      } else if (data.method !== 'get') {
        throw new Error('Unsupported Stage request');
      }
      const values = await props.backend.getSettings(signal);
      channel.postMessage({ id, ok: true, scene: JSON.stringify(values) });
    } catch {
      channel.postMessage({ id, ok: false });
    }
  };
}
window.addEventListener('message', attach, { signal: controller.signal });
watch(() => props.alert, alert => {
  if (!alert) return;
  const { kind, document, eventId, text, durationMs } = alert;
  port?.postMessage({ event: { pluginId, eventType: 'overlay.alert', event: { kind, document, eventId, text, durationMs } } });
});
onBeforeUnmount(() => {
  controller.abort();
  port?.close();
});
</script>

<template>
  <Teleport to="body">
    <BaseDialog :open="true" :title="alertCopy[locale].title" :width="850" mobile-fullscreen @update:open="emit('close')">
      <iframe
        ref="frame"
        class="demo-alert-frame"
        :title="alertCopy[locale].title"
        sandbox="allow-scripts"
        referrerpolicy="no-referrer"
        :srcdoc="html"
      />
    </BaseDialog>
  </Teleport>
</template>
