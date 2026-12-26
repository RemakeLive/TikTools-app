<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef, useTemplateRef, watch } from 'vue';
import type { BrokerBackend } from '@/entities/plugin/api/plugin-webview-host.ts';
import BaseButton from '@/shared/ui/button/BaseButton.vue';
import BaseDialog from '@/shared/ui/dialog/BaseDialog.vue';
import IconPlay from '@/shared/ui/icon/icons/IconPlay.vue';
import BaseSegmented from '@/shared/ui/segmented/BaseSegmented.vue';
import BaseSwitch from '@/shared/ui/switch/BaseSwitch.vue';
import BaseTextField from '@/shared/ui/text-field/BaseTextField.vue';
import type { DemoLocale } from '../scenarios.ts';
import AlertCard from './AlertCard.vue';
import { alertCopy } from './copy.ts';
import { accents, defaultAlerts, durations, effects, kinds, messageLimit, parseSettings, styledAlert, type AlertKind, type StyledAlert } from './settings.ts';

const props = defineProps<{
  locale: DemoLocale;
  backend: Pick<BrokerBackend, 'getSettings' | 'setSettings'>;
}>();
const emit = defineEmits<{ close: []; trigger: [alert: StyledAlert] }>();
const t = alertCopy[props.locale];
const eventOptions = kinds.map(value => ({ value, label: t[value] }));
const animations = effects.map(value => ({ value, label: t[value] }));
const times = durations.map(value => ({ value, label: value + ' s' }));
const kind = ref<AlertKind>('gift');
const draft = ref(defaultAlerts(props.locale));
const rule = computed(() => draft.value[kind.value]);
const valid = computed(() => parseSettings(draft.value));
const status = ref<'loading' | 'ready' | 'draft' | 'saving' | 'saved' | 'failed'>('loading');
const frame = useTemplateRef<HTMLIFrameElement>('frame');
const target = shallowRef<HTMLElement>();
const controller = new AbortController();
const sample = computed(() => styledAlert(draft.value, kind.value === 'gift'
  ? { id: 'sample-gift', type: 'live.gift', user: { nickname: 'Sofía' }, data: { giftName: 'Rose' } }
  : kind.value === 'chat'
    ? { id: 'sample-chat', type: 'live.chat', user: { nickname: 'Luna' }, data: { comment: 'Hello TikTools!' } }
    : { id: 'sample-follow', type: 'live.follow', user: { nickname: 'Leo' }, data: {} }, true));
const visible = ref(true);
const replay = ref(0);
const playing = ref(false);
const validId = computed(() => /^[a-zA-Z0-9_-]{1,64}$/.test(draft.value.document));
let timer: ReturnType<typeof setTimeout> | undefined;

watch(draft, () => { status.value = 'draft'; }, { deep: true, flush: 'sync' });
watch(sample, () => {
  playing.value = false;
  clearTimeout(timer);
  visible.value = true;
});
function play() {
  if (!sample.value) return;
  clearTimeout(timer);
  playing.value = true;
  replay.value++;
  visible.value = true;
  timer = setTimeout(() => { visible.value = false; }, sample.value.durationMs);
}

// Only the demo's own Vue components enter this script-free document. Never
// load a plugin URL or interpolate settings into markup in this frame.
let themeObserver: MutationObserver | undefined;
async function mountFrame() {
  const doc = frame.value?.contentDocument;
  if (!doc) {
    status.value = 'failed';
    return;
  }
  doc.documentElement.lang = props.locale;
  doc.documentElement.className = 'demo-alert-document';
  const root = document.documentElement;
  const syncTheme = () => {
    const { theme, appearance } = root.dataset;
    doc.documentElement.dataset.theme = theme ?? 'dark';
    if (appearance) doc.documentElement.dataset.appearance = appearance;
    else delete doc.documentElement.dataset.appearance;
    doc.documentElement.style.cssText = root.style.cssText;
  };
  syncTheme();
  themeObserver?.disconnect();
  themeObserver = new MutationObserver(syncTheme);
  themeObserver.observe(root, { attributes: true, attributeFilter: ['data-theme', 'data-appearance', 'style'] });
  for (const style of document.head.querySelectorAll('link[rel="stylesheet"], style')) {
    doc.head.append(style.cloneNode(true));
  }
  target.value = doc.body;
  try {
    const settings = parseSettings(await props.backend.getSettings(controller.signal));
    if (!settings) throw new Error('Invalid alert settings');
    draft.value = settings;
    status.value = 'ready';
  } catch {
    status.value = 'failed';
  }
}
async function save(trigger = false) {
  if (!valid.value || status.value === 'saving') return;
  const alert = sample.value;
  status.value = 'saving';
  try {
    await props.backend.setSettings(valid.value, controller.signal);
    if (controller.signal.aborted || status.value !== 'saving') return;
    status.value = 'saved';
    if (trigger && alert) emit('trigger', alert);
  } catch {
    status.value = 'failed';
  }
}
onBeforeUnmount(() => {
  clearTimeout(timer);
  themeObserver?.disconnect();
  controller.abort();
});
</script>

<template>
  <!-- The showcase hides the demo toolbar, which owns this component. -->
  <Teleport to="body">
    <BaseDialog :open="true" :title="t.title" :width="850" mobile-fullscreen @update:open="emit('close')">
      <p v-if="status === 'failed'" role="alert">{{ t.failed }}</p>
      <iframe
        ref="frame"
        class="demo-alert-frame"
        :title="t.title"
        sandbox="allow-same-origin"
        referrerpolicy="no-referrer"
        srcdoc="<!doctype html><html><head></head><body></body></html>"
        @load="mountFrame"
      />
      <Teleport v-if="target && status !== 'loading' && status !== 'failed'" :to="target">
        <div class="demo-alert-editor" @keydown.esc.prevent="emit('close')">
          <section class="demo-alert-stage" :aria-label="t.preview">
            <div class="demo-alert-canvas">
              <AlertCard v-if="visible && sample" :key="replay" :alert="sample" :still="!playing" :locale="locale" data-testid="demo-alert-sample" />
              <span v-else>{{ t.waiting }}</span>
            </div>
            <BaseButton :disabled="!sample" @click="play">
              <template #icon><IconPlay /></template>
              {{ t.test }}
            </BaseButton>
            <BaseButton variant="primary" :disabled="!valid || !sample || status === 'saving'" @click="save(true)">
              {{ t.trigger }}
            </BaseButton>
          </section>
          <section class="demo-alert-fields" :aria-label="t.title" :inert="status === 'saving'">
            <BaseSegmented v-model="kind" :options="eventOptions" />
            <BaseSwitch v-model="rule.enabled">{{ t.active }}</BaseSwitch>
            <label for="alert-message">{{ t.message }}</label>
            <BaseTextField
              id="alert-message" v-model="rule.message" :maxlength="messageLimit"
              :invalid="!sample" :aria-label="t.message" aria-describedby="alert-tokens"
            />
            <small id="alert-tokens">{{ kind === 'gift' ? '{name} · {gift}' : kind === 'chat' ? '{name} · {message}' : '{name}' }}</small>
            <span>{{ t.color }}</span>
            <div class="demo-alert-options" role="group" :aria-label="t.color">
              <BaseButton
                v-for="accent in accents" :key="accent" size="sm"
                :pressed="rule.accent === accent" @click="rule.accent = accent"
              >
                <template #icon><span class="demo-alert-dot" :data-accent="accent" /></template>
                {{ t[accent] }}
              </BaseButton>
            </div>
            <span>{{ t.duration }}</span>
            <BaseSegmented v-model="rule.seconds" :options="times" />
            <BaseSegmented v-model="rule.effect" :options="animations" />
            <div class="demo-alert-options">
              <BaseSwitch v-model="rule.badge">{{ t.badge }}</BaseSwitch>
              <BaseSwitch v-model="rule.sound">{{ t.sound }}</BaseSwitch>
            </div>
            <label for="stage-document">{{ t.document }}</label>
            <BaseTextField id="stage-document" v-model="draft.document" :maxlength="64" :invalid="!validId" :aria-label="t.document" />
            <small role="status">{{ !validId ? t.invalidId : !valid ? t.invalid : status === 'saved' ? t.saved : status === 'draft' ? t.draft : '' }}</small>
            <div class="demo-alert-options">
              <BaseButton variant="ghost" @click="draft = defaultAlerts(locale)">{{ t.reset }}</BaseButton>
              <BaseButton :disabled="!valid || status === 'saving'" @click="save()">{{ t.save }}</BaseButton>
            </div>
          </section>
        </div>
      </Teleport>
    </BaseDialog>
  </Teleport>
</template>
