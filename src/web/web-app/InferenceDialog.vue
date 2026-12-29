<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import type { Manifest } from '@tiktools/browser-inference/models';
import BaseButton from '@/shared/ui/button/BaseButton.vue';
import BaseDialog from '@/shared/ui/dialog/BaseDialog.vue';
import BaseTextArea from '@/shared/ui/text-area/BaseTextArea.vue';
import BaseSearchSelect from '@/shared/ui/search-select/BaseSearchSelect.vue';
import IconStop from '@/shared/ui/icon/icons/IconStop.vue';
import IconTrash from '@/shared/ui/icon/icons/IconTrash.vue';
import { isLocale } from '@/shared/i18n/supported-locales.ts';
import { inferenceCopy } from './inference-copy.ts';
import IconDownload from '@/shared/ui/icon/icons/IconDownload.vue';
import IconPlay from '@/shared/ui/icon/icons/IconPlay.vue';
import { Progress } from '@remakelive/ui';
import { formatBytes } from '@/shared/lib/format-bytes.ts';
import BaseStatus from '@/shared/ui/status/BaseStatus.vue';
import IconArrowUpRight from '@/shared/ui/icon/icons/IconArrowUpRight.vue';
import IconShield from '@/shared/ui/icon/icons/IconShield.vue';
import IconVolume from '@/shared/ui/icon/icons/IconVolume.vue';
import InferenceModelFiles from './InferenceModelFiles.vue';
import WebResourceLink from './WebResourceLink.vue';
import { engineFor } from './inference-plugins.ts';
import type { InferenceEngine } from './inference-engine.ts';
import type { WebAppCopy } from './copy.ts';
import { useMissingVoice } from '@/shared/composables/use-missing-voice.ts';
import { actionMessages } from './browser-actions.ts';
import { speechQueue } from './speech-queue.ts';

const props = defineProps<{
  plugin: Manifest;
  text: WebAppCopy['inference'];
  locale: string;
  engine: InferenceEngine;
  busy: boolean;
  error: string;
}>();
const emit = defineEmits<{ close: []; remove: []; stop: [] }>();
const speech = engineFor(props.plugin) === 'speech';
const state = props.engine.state;
const language = computed(() => state.language || props.locale);
const supported = computed(() => props.plugin.languages.includes(language.value));
const languages = computed(() => {
  const labels = new Intl.DisplayNames([props.locale], { type: 'language' });
  return props.plugin.languages.map(value => ({ value, label: labels.of(value) || value }))
    .sort((a, b) => a.label.localeCompare(b.label, props.locale));
});
const missingVoice = useMissingVoice(() => speech && !state.ready && !state.loading);
const sample = computed(() => {
  if (!speech || !state.ready) return props.text.sample;
  return isLocale(language.value) ? inferenceCopy[language.value].sample : '';
});
const preview = ref<string>(sample.value);
const limit = speech ? 240 : 220;
const result = ref('');
const failed = ref(false);
const testing = ref(false);
let playback: AbortController | undefined;
watch(preview, () => { result.value = ''; });
watch(sample, (value, previous) => {
  if (preview.value === previous) preview.value = value;
});
function choose(value: string) {
  if (!props.plugin.languages.includes(value)) return;
  state.language = value;
  result.value = '';
}
function load(files?: File[]) {
  result.value = '';
  const selected = state.language;
  props.engine.load(files);
  state.language = selected;
}
function unload() {
  emit('stop');
  result.value = '';
  props.engine.unload();
}
async function test() {
  if (testing.value) return;
  testing.value = true;
  result.value = '';
  failed.value = false;
  const controller = new AbortController();
  playback = controller;
  try {
    if (speech) {
      const issue = state.ready
        ? await props.engine.play(preview.value, language.value, controller.signal)
        : await speechQueue()(preview.value, controller.signal, props.locale);
      if (controller.signal.aborted) return;
      failed.value = !!issue;
      result.value = issue || props.text.played;
    } else {
      const verdict = await props.engine.classify(preview.value);
      const percent = new Intl.NumberFormat(props.locale, { style: 'percent' }).format(verdict.confidence);
      result.value = props.text[verdict.severity] + ' · ' + props.text.confidence + ' ' + percent;
      failed.value = verdict.severity !== 'low';
    }
  } catch {
    if (!controller.signal.aborted) {
      failed.value = true;
      result.value = state.ready ? props.text.skipped : props.text.error;
    }
  } finally {
    playback = undefined;
    testing.value = false;
  }
}
onBeforeUnmount(() => playback?.abort());
</script>

<template>
  <BaseDialog :open="true" :title="plugin.name" :width="660" @update:open="!$event && emit('close')">
    <div class="web-engine" :data-inference="plugin.id">
      <div v-if="!state.ready && !state.loading" class="web-engine__mode">
        <IconVolume v-if="speech" :size="20" aria-hidden="true" />
        <IconShield v-else :size="20" aria-hidden="true" />
        <div>
          <strong>{{ speech ? text.voice : text.filters }}</strong>
          <p>{{ missingVoice ? actionMessages(locale).noVoice : speech ? text.speech : text.moderation }}</p>
        </div>
        <BaseStatus v-if="!missingVoice" :label="text.ready" tone="success" />
      </div>
      <section class="web-engine__model" :aria-label="plugin.model">
        <div class="web-engine__row">
          <div class="web-engine__info">
            <div class="web-engine__row">
              <WebResourceLink resource="reference" :url="plugin.modelUrl">
                <strong>{{ plugin.model }}</strong> <IconArrowUpRight :size="12" aria-hidden="true" />
              </WebResourceLink>
              <BaseStatus v-if="state.ready" :label="text.ready" tone="success" role="status" />
            </div>
            <div class="web-engine__meta">
              <span v-if="!state.ready && !state.loading">{{ text.optional }}</span>
              <span>{{ formatBytes(plugin.size, locale) }}</span>
              <WebResourceLink resource="reference" :url="plugin.licenseUrl">
                {{ plugin.license }} <IconArrowUpRight :size="12" aria-hidden="true" />
              </WebResourceLink>
            </div>
          </div>
          <BaseButton v-if="state.ready || state.loading" :disabled="testing" @click="unload">
            {{ state.loading ? text.cancel : text.unload }}
          </BaseButton>
          <BaseButton v-else-if="supported" variant="primary" :disabled="testing" @click="load()">
            <template #icon><IconDownload /></template>{{ text.download }}
          </BaseButton>
        </div>
        <Progress v-if="state.loading" :value="state.progress" :label="text.loading + ' · ' + state.progress + '%'" />
        <div v-if="speech && !state.loading && (state.ready || !plugin.languages.includes(locale))" class="web-engine__language">
          <span>{{ text.language }}</span>
          <BaseSearchSelect
            :model-value="supported ? language : ''" :options="languages" :aria-label="text.language"
            :placeholder="text.unsupported" :disabled="testing" @update:model-value="choose"
          />
        </div>
        <p v-if="!speech && state.ready">{{ text.match }}</p>
        <InferenceModelFiles
          v-if="supported && !state.loading && !state.ready" :files="plugin.files" :locale="locale" :text="text"
          :disabled="testing" @load="load"
        />
        <p v-if="!supported && !speech">{{ text.unsupported }}</p>
      </section>
      <section v-if="(speech || state.ready) && !state.loading" class="web-engine__test">
        <label class="web-field">
          <span class="web-engine__caption">{{ text.message }}</span>
          <BaseTextArea v-model="preview" :rows="3" :max-length="limit" :aria-label="text.message" :disabled="testing" />
        </label>
        <div class="web-engine__row">
          <div class="web-engine__feedback" role="status">
            <Progress
              v-if="testing && speech && state.busy" :value="state.synthesis"
              :label="text.generating + ' · ' + state.synthesis + '%'"
            />
            <BaseStatus v-else-if="testing" :label="speech ? text.playing : text.checking" tone="info" />
            <BaseStatus v-else-if="result && !state.failed" :label="result" :tone="failed ? 'warning' : 'success'" />
          </div>
          <BaseButton v-if="testing && speech" @click="playback?.abort()">
            <template #icon><IconStop /></template>{{ text.cancel }}
          </BaseButton>
          <BaseButton v-else variant="primary" :disabled="state.busy || missingVoice || testing || !preview.trim()" @click="test">
            <template #icon><IconPlay /></template>{{ text.test }}
          </BaseButton>
        </div>
      </section>
      <p v-if="state.failed || error" role="alert">{{ error || text.error }}</p>
      <div class="web-engine__row web-engine__footer">
        <BaseButton variant="ghost" :disabled="busy || testing" @click="emit('remove')">
          <template #icon><IconTrash /></template>{{ text.uninstall }}
        </BaseButton>
        <BaseButton @click="emit('close')">{{ text.done }}</BaseButton>
      </div>
    </div>
  </BaseDialog>
</template>
