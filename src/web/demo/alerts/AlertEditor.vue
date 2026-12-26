<script setup lang="ts">
import { onBeforeUnmount, useTemplateRef, watch } from 'vue';
import type { WebAlert } from '@tiktools/overlay-sdk';
import { stageApi } from '@tiktools/stage-alerts';
import type { BrokerBackend } from '@/entities/plugin/api/plugin-webview-host.ts';
import BaseDialog from '@/shared/ui/dialog/BaseDialog.vue';
import type { DemoLocale } from '../scenarios.ts';
import { downloadStage } from './export.ts';
import { guideCopy } from './guide.ts';
import { alertCopy } from './copy.ts';
import { parseSettings, type StyledAlert } from './settings.ts';

const props = defineProps<{
  locale: DemoLocale;
  backend: Pick<BrokerBackend, 'getSettings' | 'setSettings'>;
  html: string;
  allowExport: boolean;
  alert: StyledAlert | null;
}>();
const emit = defineEmits<{ close: []; preview: [alert: WebAlert] }>();
const frame = useTemplateRef<HTMLIFrameElement>('frame');
const controller = new AbortController();
let adapter: ReturnType<typeof stageApi.serve> | undefined;
let ready = false;

function attach(event: MessageEvent) {
  const source = frame.value?.contentWindow;
  if (!source || event.source !== source || event.origin !== 'null'
    || event.data !== 'tiktools:plugin-port:v1' || event.ports.length !== 1 || adapter) return;
  const port = event.ports[0];
  if (!port) return;
  adapter = stageApi.serve(port, {
    async load(_, signal) {
      const settings = parseSettings(await props.backend.getSettings(signal));
      if (!settings) throw new Error('Invalid Stage document');
      return settings;
    },
    ready() {
      ready = true;
      forward(props.alert);
      return null;
    },
    async save(scene, signal) {
      await props.backend.setSettings(scene, signal);
      return null;
    },
    preview(alert) {
      emit('preview', alert);
      return null;
    },
    exportDocument(scene) {
      if (!props.allowExport || !downloadStage(scene)) throw new Error('Export unavailable');
      return null;
    },
    close() {
      emit('close');
      return null;
    },
  });
}
window.addEventListener('message', attach, { signal: controller.signal });
function forward(alert: StyledAlert | null) {
  if (alert && ready) adapter?.emit('alert', alert);
}
watch(() => props.alert, forward);
onBeforeUnmount(() => {
  controller.abort();
  adapter?.dispose();
});
</script>

<template>
  <Teleport to="body">
    <BaseDialog :open="true" :title="alertCopy[locale].title" :width="850" mobile-fullscreen @update:open="emit('close')">
      <small>{{ guideCopy[locale].test }}</small>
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
