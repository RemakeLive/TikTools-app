<script setup lang="ts">
import { DESKTOP_DOWNLOAD_URL } from '@/shared/lib/product.ts';
import { computed, inject, onBeforeUnmount, ref, shallowRef } from 'vue';
import { useI18n } from 'vue-i18n';
import type { PluginStatus } from '@automation/behavior/types.ts';
import BaseButton from '@/shared/ui/button/BaseButton.vue';
import BaseTextField from '@/shared/ui/text-field/BaseTextField.vue';
import { normalizeLocale } from '@/shared/i18n/supported-locales.ts';
import { localSpeech, type SpeechPreview } from '@/shared/lib/local-speech.ts';
import { speechPreviewKey } from './speech-preview.ts';
import { alertCopy } from './alerts/copy.ts';
import { alertEditorKey } from './alerts/settings.ts';
import { overlayPreviewId, stageRelease, stageVersion } from './fixtures/catalog.ts';
import { previewCopy } from './plugin-preview-copy.ts';

const props = defineProps<{ descriptor: PluginStatus['descriptor'] }>();
const { locale } = useI18n();
const language = computed(() => normalizeLocale(locale.value) ?? 'en');
const copy = computed(() => previewCopy[language.value]);
const editor = inject(alertEditorKey, null);
const speech = props.descriptor.actionTypeIds.includes('demo.audio.speak');
const customSpeech = inject(speechPreviewKey, null);
const synth = speech && typeof SpeechSynthesisUtterance !== 'undefined' ? window.speechSynthesis : undefined;
const provider = shallowRef<SpeechPreview>();
const sample = ref(copy.value.sample);
const failed = ref(false);
const playing = shallowRef<AbortController>();
function refresh() {
  provider.value = customSpeech ?? (synth && localSpeech(synth, language.value));
}
refresh();
synth?.addEventListener('voiceschanged', refresh);
function stop() {
  playing.value?.abort();
  playing.value = undefined;
}
async function play() {
  if (!provider.value || !sample.value.trim() || playing.value) return;
  const controller = new AbortController();
  playing.value = controller;
  failed.value = false;
  try {
    await provider.value.play(sample.value.trim().slice(0, 240), controller.signal);
  } catch {
    if (!controller.signal.aborted) failed.value = true;
  } finally {
    if (playing.value === controller) playing.value = undefined;
  }
}
onBeforeUnmount(() => {
  synth?.removeEventListener('voiceschanged', refresh);
  stop();
});
</script>

<template>
  <div class="plugin-details__column">
    <p>{{ descriptor.id === overlayPreviewId ? copy.session : copy.limits }}</p>
    <BaseButton v-if="descriptor.id === overlayPreviewId && editor?.installed()" @click="editor.open($event.currentTarget)">
      {{ alertCopy[language].title }}
    </BaseButton>
    <a v-if="descriptor.id === overlayPreviewId" :href="stageRelease" target="_blank" rel="noopener noreferrer">
      {{ copy.stage }} · {{ stageVersion }}
    </a>
    <template v-if="speech">
      <label for="demo-speech">{{ copy.label }}</label>
      <BaseTextField id="demo-speech" v-model="sample" maxlength="240" />
      <BaseButton v-if="playing" @click="stop">{{ copy.stop }}</BaseButton>
      <BaseButton v-else :disabled="!provider || !sample.trim()" @click="play">{{ copy.play }}</BaseButton>
      <p v-if="!provider || failed" role="status">{{ copy.unavailable }}</p>
    </template>
    <a :href="DESKTOP_DOWNLOAD_URL" target="_blank" rel="noopener noreferrer">{{ copy.desktop }}</a>
  </div>
</template>
