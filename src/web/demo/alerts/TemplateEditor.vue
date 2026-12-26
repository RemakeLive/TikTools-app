<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef, useTemplateRef } from 'vue';
import { webAlert, type WebAlert } from '@tiktools/overlay-sdk';
import BaseDialog from '@/shared/ui/dialog/BaseDialog.vue';
import BaseButton from '@/shared/ui/button/BaseButton.vue';
import IconPlay from '@/shared/ui/icon/icons/IconPlay.vue';
import IconCode from '@/shared/ui/icon/icons/IconCode.vue';
import IconDownload from '@/shared/ui/icon/icons/IconDownload.vue';
import type { DemoLocale } from '../scenarios.ts';
import { alertCopy } from './copy.ts';
import { guideCopy } from './guide.ts';
import { kinds, type AlertKind, type AlertSettings } from './settings.ts';
import { sample, project, starter } from './template.ts';

const props = defineProps<{ locale: DemoLocale; settings: AlertSettings; standalone: boolean; source: string }>();
const emit = defineEmits<{ close: []; edit: [source: string]; preview: [alert: WebAlert] }>();
const t = computed(() => guideCopy[props.locale]);
const labels = computed(() => alertCopy[props.locale]);
const kind = ref<AlertKind>('gift');
const code = computed({ get: () => props.source, set: value => emit('edit', value) });
const frameUrl = new URL('stage.html', document.baseURI).href;
const error = ref('');
const busy = ref(false);
const frame = useTemplateRef<HTMLIFrameElement>('frame');
const scene = shallowRef<ReturnType<typeof project>>();
let port: MessagePort | undefined;
let timeout: ReturnType<typeof setTimeout> | undefined;
let pending: WebAlert | undefined;

function stop() {
  clearTimeout(timeout);
  port?.close();
  port = undefined;
  pending = undefined;
  busy.value = false;
}
function run(notify = true) {
  stop();
  const alert = sample(props.settings, kind.value);
  if (!alert) {
    error.value = labels.value.failed;
    return;
  }
  scene.value = project(code.value, alert, labels.value[alert.kind]);
  pending = notify ? webAlert(alert) : undefined;
  busy.value = true;
  error.value = '';
  if (frame.value) attach();
  timeout = setTimeout(() => {
    stop();
    scene.value = undefined;
    error.value = labels.value.failed;
  }, 30000);
}
function attach() {
  const target = frame.value?.contentWindow;
  if (!busy.value || port || !target) return;
  const channel = new MessageChannel();
  port = channel.port1;
  port.onmessage = ({ data }) => {
    if (port !== channel.port1) return;
    if (data.ok && pending) emit('preview', pending);
    if (!data.ok) error.value = data.error || labels.value.failed;
    stop();
  };
  target.postMessage({ type: 'stage:once', scene: scene.value }, '*', [channel.port2]);
}
function download() {
  const alert = sample(props.settings, kind.value);
  if (!alert || !navigator.userActivation?.isActive) return;
  const json = JSON.stringify(project(code.value, alert, labels.value[alert.kind]), null, 2);
  const link = document.createElement('a');
  link.download = 'stage-alert.json';
  link.href = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
  try { link.click(); }
  finally { setTimeout(() => URL.revokeObjectURL(link.href), 1000); }
}
// Only the built-in example runs automatically. Drafts wait for an explicit click.
if (code.value === starter) run(false);
onBeforeUnmount(stop);
</script>

<template>
  <Teleport to="body">
    <BaseDialog :open="true" :title="'Stage Alerts · ' + t.title" :width="1060" mobile-fullscreen @update:open="emit('close')">
      <template #header-actions>
        <a v-if="standalone" class="demo-template-studio-link" target="_blank" rel="noopener noreferrer"
          href="https://remakelive.github.io/stage-engine/#overlay">{{ t.studio }} ↗</a>
      </template>
      <div class="demo-template-studio">
        <section class="demo-template-source">
          <div class="demo-template-strip"><IconCode /> Alert.vue</div>
          <textarea v-model="code" aria-label="Alert.vue" maxlength="65536" spellcheck="false" autocapitalize="off" autocomplete="off" />
        </section>
        <section class="demo-template-output">
          <div class="demo-template-strip"><i />{{ t.preview }}<span>800 × 450</span></div>
          <div class="demo-template-canvas" :aria-busy="busy">
            <iframe v-if="scene" ref="frame" :title="t.preview" sandbox="allow-scripts" referrerpolicy="no-referrer"
              :src="frameUrl" @load="attach" />
            <span v-if="busy" role="status">{{ t.running }}</span>
            <span v-else-if="error" role="alert">{{ error }}</span>
            <span v-else-if="!scene">{{ t.run }}</span>
          </div>
          <div class="demo-template-events">
            <BaseButton v-for="item in kinds" :key="item" :pressed="kind === item" @click="kind = item">{{ labels[item] }}</BaseButton>
          </div>
        </section>
      </div>
      <div class="demo-template-actions">
        <small>{{ t.trust }}</small>
        <BaseButton :title="t.download" :aria-label="t.download" @click="download"><IconDownload /></BaseButton>
        <BaseButton variant="primary" :disabled="busy || !code.trim()" @click="run()"><IconPlay />{{ t.run }}</BaseButton>
      </div>
    </BaseDialog>
  </Teleport>
</template>
