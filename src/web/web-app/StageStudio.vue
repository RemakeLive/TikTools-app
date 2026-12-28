<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue';
import type { AlertSettings } from '@tiktools/stage-alerts';
import { attachStudio } from '@/shared/lib/stage-studio.ts';
import type { Locale } from '@/shared/i18n/supported-locales.ts';
import StageStudioFrame from '@/shared/ui/stage/StageStudioFrame.vue';
import BaseButton from '@/shared/ui/button/BaseButton.vue';
import BaseDialog from '@/shared/ui/dialog/BaseDialog.vue';
import IconLayers from '@/shared/ui/icon/icons/IconLayers.vue';
import IconPlay from '@/shared/ui/icon/icons/IconPlay.vue';
import { alertCopy } from '@demo/alerts/copy.ts';
import type { StageCopy } from './stage-copy.ts';
import type { Trigger } from './stage-live.ts';
import { studioProject, studioStyle } from './stage-studio.ts';

const props = defineProps<{
  locale: Locale;
  text: StageCopy;
  trigger: Trigger;
  settings: AlertSettings;
  disabled: boolean;
}>();
const emit = defineEmits<{ apply: [value: NonNullable<ReturnType<typeof studioStyle>>] }>();
// The published demo and web workspace share one pinned Studio distribution.
const base = import.meta.env.DEV ? 'studio/' : '../demo/studio/';
const open = ref(false);
const ready = ref(false);
const failed = ref(false);
const style = ref<ReturnType<typeof studioStyle>>();
const changed = computed(() => {
  const draft = props.settings[props.trigger];
  return style.value && (style.value.accent !== draft.accent || style.value.seconds !== draft.seconds);
});

let port: MessagePort | undefined;
function close() {
  port?.close();
  port = undefined;
  open.value = ready.value = failed.value = false;
  style.value = undefined;
}
onBeforeUnmount(close);

function attach(target: Window) {
  port?.close();
  const { locale, settings, trigger } = props;
  const document = studioProject(settings, trigger, alertCopy[locale][trigger]);
  const current = attachStudio(target, { locale, document }, ({ data }) => {
    if (current !== port) return;
    if (data?.type === 'error') failed.value = true;
    if (data?.type !== 'project') return;
    ready.value = true;
    style.value = studioStyle(data.document, trigger);
  });
  port = current;
}

function apply() {
  if (!style.value || !changed.value || props.disabled) return;
  emit('apply', style.value);
  close();
}
</script>

<template>
  <BaseButton :disabled="disabled" @click="open = true">
    <template #icon><IconLayers /></template>Stage Studio
  </BaseButton>
  <BaseDialog
    v-if="open" :open="true" mobile-fullscreen :width="1360" title="Stage Studio"
    @update:open="!$event && close()"
  >
    <div class="web-studio">
      <p v-if="failed" role="alert">{{ text.overlayFailed }}</p>
      <StageStudioFrame v-else :base="base" @attach="attach" />
      <div class="web-studio__tools">
        <span>{{ text.studioHint }}</span>
        <BaseButton :disabled="!ready" @click="port?.postMessage({ type: 'test' })">
          <template #icon><IconPlay /></template>{{ text.preview }}
        </BaseButton>
        <BaseButton variant="primary" :disabled="!changed || disabled" @click="apply">
          {{ text.applyStyle }}
        </BaseButton>
      </div>
    </div>
  </BaseDialog>
</template>
