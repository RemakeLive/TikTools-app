<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue';
import { TutorialPreview } from '@remakelive/ui';

const props = defineProps<{
  src: string;
  title: string;
  stepIds: readonly string[];
  labels: { preview: string; reset: string; closed: string; failed: string };
}>();
const index = defineModel<number>('index', { default: 0 });
const frame = useTemplateRef<HTMLIFrameElement>('frame');
// The caller keys this component by the trusted, same-site catalog URL.
const instance = new URL(props.src).searchParams.get('instance');
const revision = ref(0);
const status = ref<'closed' | 'failed'>();
const startupTimeoutMs = 10_000;
let timer: ReturnType<typeof setTimeout> | undefined;
let displayed: number | undefined;

function select() {
  const step = props.stepIds[index.value];
  if (!instance || !step || displayed === undefined || displayed === index.value) return;
  // An opaque child has no targetable origin. Only public lesson identifiers
  // go to this specific window, never arbitrary commands or application data.
  frame.value?.contentWindow?.postMessage({ type: 'remake-tutorial:select', instance, step }, '*');
}
function receive(event: MessageEvent) {
  const child = frame.value?.contentWindow;
  if (!child || event.source !== child || event.origin !== 'null' || !instance || event.data?.instance !== instance) return;
  if (event.data.type === 'remake-tutorial:end') {
    clearTimeout(timer);
    displayed = undefined;
    status.value = 'closed';
    return;
  }
  if (event.data.type !== 'remake-tutorial:step') return;
  const next = props.stepIds.indexOf(event.data.step);
  if (next < 0) return;
  clearTimeout(timer);
  status.value = undefined;
  const first = displayed === undefined;
  displayed = next;
  // Honor a selection made while the preview was still booting.
  if (first) select();
  else index.value = next;
}
function restart() {
  clearTimeout(timer);
  displayed = undefined;
  status.value = undefined;
  revision.value++;
}
function loaded() {
  clearTimeout(timer);
  if (displayed === undefined && !status.value) timer = setTimeout(() => { status.value = 'failed'; }, startupTimeoutMs);
}
watch(index, () => {
  if (status.value) restart();
  else select();
});
onMounted(() => window.addEventListener('message', receive));
onBeforeUnmount(() => {
  clearTimeout(timer);
  window.removeEventListener('message', receive);
});
</script>

<template>
  <div class="rm-tutorial-frame">
    <TutorialPreview screen :label="labels.preview" :reset-label="labels.reset" @reset="index = 0; restart()">
      <iframe
        :key="revision"
        ref="frame"
        :src="src"
        :title="title"
        sandbox="allow-scripts"
        referrerpolicy="no-referrer"
        @load="loaded"
      />
      <div v-if="status" class="rm-tutorial-frame__status" role="status">{{ labels[status] }}</div>
    </TutorialPreview>
  </div>
</template>
