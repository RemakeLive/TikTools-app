<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef, useTemplateRef } from 'vue';
import BaseButton from '@/shared/ui/button/BaseButton.vue';
import IconPlay from '@/shared/ui/icon/icons/IconPlay.vue';
import IconCode from '@/shared/ui/icon/icons/IconCode.vue';
import type { DemoLocale } from '../scenarios.ts';
import { alertCopy } from './copy.ts';
import { guideCopy } from './guide.ts';
import type { AlertSettings } from './settings.ts';
import { sampleAlert } from '@tiktools/stage-alerts';
import { project, starterSource } from './template.ts';

const props = defineProps<{ locale: DemoLocale; settings: AlertSettings }>();
const t = computed(() => guideCopy[props.locale]);
const labels = computed(() => alertCopy[props.locale]);

const code = ref(starterSource);
const input = computed(() => sampleAlert(props.settings, 'gift'));
const lastSource = ref('');
const frameUrl = new URL('stage.html', document.baseURI).href;
const error = ref('');
const busy = ref(false);
const frame = useTemplateRef<HTMLIFrameElement>('frame');
const scene = shallowRef<ReturnType<typeof project>>();
let port: MessagePort | undefined;
let timeout: ReturnType<typeof setTimeout> | undefined;

function stop() {
  clearTimeout(timeout);
  port?.close();
  port = undefined;
  busy.value = false;
}
function run() {
  stop();
  const alert = input.value;
  if (!alert) {
    error.value = labels.value.failed;
    return;
  }
  lastSource.value = code.value;
  scene.value = project(code.value, alert, labels.value[alert.kind]);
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
    if (!data.ok) {
      scene.value = undefined;
      error.value = data.error || labels.value.failed;
    }
    stop();
  };
  target.postMessage({ type: 'stage:once', scene: scene.value }, '*', [channel.port2]);
}
onBeforeUnmount(stop);
</script>

<template>
  <div class="demo-template-studio">
    <section class="demo-template-source">
      <div class="demo-template-strip">
        <IconCode /> Alert.vue
        <BaseButton v-if="!code.trim()" size="sm" @click="code = starterSource">{{ t.example }}</BaseButton>
      </div>
      <textarea
        v-model="code"
        placeholder="&lt;template&gt;…&lt;/template&gt;"
        aria-label="Alert.vue"
        maxlength="65536"
        spellcheck="false"
        autocapitalize="off"
        autocomplete="off"
      />
    </section>
    <section class="demo-template-output">
      <div class="demo-template-strip">
        {{ t.preview }}
        <span>{{ scene && lastSource !== code ? t.changed : '800 × 450' }}</span>
      </div>
      <div class="demo-template-canvas" :aria-busy="busy">
        <iframe
          v-if="scene"
          ref="frame"
          :title="t.preview"
          sandbox="allow-scripts"
          referrerpolicy="no-referrer"
          :src="frameUrl"
          @load="attach"
        />
        <span v-if="busy" role="status">{{ t.running }}</span>
        <span v-else-if="error" role="alert">{{ error }}</span>
        <dl v-else-if="!scene && input" :aria-label="t.data">
          <dt>kind</dt><dd>{{ labels[input.kind] }}</dd>
          <dt>text</dt><dd>{{ input.text }}</dd>
        </dl>
      </div>
      <div class="demo-template-actions">
        <small>{{ t.trust }}</small>
        <BaseButton variant="primary" :disabled="busy || !code.trim()" @click="run">
          <template #icon><IconPlay /></template>
          {{ t.run }}
        </BaseButton>
      </div>
    </section>
  </div>
</template>
