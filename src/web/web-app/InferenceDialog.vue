<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue';
import type { Manifest } from '@tiktools/browser-inference/models';
import BaseButton from '@/shared/ui/button/BaseButton.vue';
import BaseDialog from '@/shared/ui/dialog/BaseDialog.vue';
import BaseTextField from '@/shared/ui/text-field/BaseTextField.vue';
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
const supported = computed(() => props.plugin.languages.includes(props.locale));
const state = props.engine.state;
const missingVoice = useMissingVoice(() => speech && !state.ready && !state.loading);
const preview = ref<string>(props.text.sample);
const result = ref('');
const testing = ref(false);
const playback = new AbortController();

function load(files?: File[]) {
  result.value = '';
  props.engine.load(files);
}
function unload() {
  emit('stop');
  result.value = '';
  props.engine.unload();
}
async function test() {
  testing.value = true;
  result.value = '';
  try {
    if (speech) {
      const issue = state.ready
        ? await props.engine.play(preview.value, props.locale, playback.signal)
        : await speechQueue()(preview.value, playback.signal, props.locale);
      result.value = issue || props.text.done;
    } else {
      const verdict = await props.engine.classify(preview.value);
      result.value = props.text[verdict.severity] + ' · ' + Math.round(verdict.confidence * 100) + '%';
    }
  } catch {
    result.value = props.text.error;
  } finally {
    testing.value = false;
  }
}
onBeforeUnmount(() => playback.abort());
</script>

<template>
  <BaseDialog :open="true" :title="plugin.name" :width="520" @update:open="!$event && emit('close')">
    <div class="web-engine" :data-inference="plugin.id">
      <div v-if="!state.ready" class="web-engine__mode">
        <IconVolume v-if="speech" :size="20" aria-hidden="true" />
        <IconShield v-else :size="20" aria-hidden="true" />
        <strong>{{ speech ? text.voice : text.filters }}</strong>
        <span role="status">
          <BaseStatus v-if="!state.loading && !missingVoice" :label="text.ready" tone="success" />
        </span>
      </div>
      <p v-if="missingVoice">{{ actionMessages(locale).noVoice }}</p>
      <p v-else-if="!state.ready">{{ speech ? text.speech : text.moderation }}</p>

      <section class="web-engine__model" :aria-label="plugin.model">
        <div class="web-engine__row">
          <div class="web-engine__info">
            <BaseStatus v-if="state.ready" :label="text.ready" tone="success" role="status" />
            <strong v-else>{{ text.optional }}</strong>
            <div class="web-engine__meta">
              <WebResourceLink resource="reference" :url="plugin.modelUrl">
                {{ plugin.model }} <IconArrowUpRight :size="12" aria-hidden="true" />
              </WebResourceLink>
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
        <template v-else-if="!state.ready">
          <InferenceModelFiles
            v-if="supported" :files="plugin.files" :locale="locale" :text="text" :disabled="testing" @load="load"
          />
          <p v-else>{{ text.unsupported }}</p>
        </template>
      </section>

      <p v-if="!speech && state.ready">{{ text.match }}</p>
      <div v-if="speech || state.ready" class="web-engine__row web-engine__test">
        <label class="web-field">{{ text.message }}
          <BaseTextField v-model="preview" :maxlength="speech ? 240 : 220" :aria-label="text.message" />
        </label>
        <BaseButton
          :variant="state.ready ? 'primary' : 'default'"
          :disabled="state.loading || state.busy || missingVoice || testing || !preview.trim()" @click="test"
        >
          <template #icon><IconPlay /></template>{{ text.test }}
        </BaseButton>
      </div>
      <p v-if="result && !state.failed" role="status">{{ result }}</p>
      <p v-if="state.failed || error" role="alert">{{ error || text.error }}</p>
      <div class="web-engine__row web-engine__footer">
        <BaseButton variant="ghost" :disabled="busy" @click="emit('remove')">{{ text.uninstall }}</BaseButton>
        <BaseButton @click="emit('close')">{{ text.done }}</BaseButton>
      </div>
    </div>
  </BaseDialog>
</template>
