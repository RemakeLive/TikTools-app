<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef, useTemplateRef } from 'vue';
import type { Manifest } from '@tiktools/browser-inference/models';
import BaseButton from '@/shared/ui/button/BaseButton.vue';
import BaseDialog from '@/shared/ui/dialog/BaseDialog.vue';
import BaseTextField from '@/shared/ui/text-field/BaseTextField.vue';
import IconDownload from '@/shared/ui/icon/icons/IconDownload.vue';
import IconPlay from '@/shared/ui/icon/icons/IconPlay.vue';
import IconFolder from '@/shared/ui/icon/icons/IconFolder.vue';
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
const fileInput = useTemplateRef('files');
const speech = engineFor(props.plugin) === 'speech';
const supported = computed(() => props.plugin.languages.includes(props.locale));
const state = props.engine.state;
const missingVoice = useMissingVoice(() => speech && !state.ready && !state.loading);
const preview = ref<string>(props.text.sample);
const result = ref('');
const testing = ref(false);
const playback = new AbortController();
const selected = shallowRef(new Map<string, File>());
const missing = computed(() => props.plugin.files.filter(file => !selected.value.has(file.name)));

function choose() {
  const input = fileInput.value;
  if (!input?.files) return;
  const files = new Map(selected.value);
  for (const file of input.files) {
    if (props.plugin.files.some(item => item.name === file.name && item.size === file.size)) files.set(file.name, file);
  }
  input.value = '';
  selected.value = files;
  result.value = files.size ? '' : props.text.error;
  if (!missing.value.length) load([...files.values()]);
}
function load(files?: File[]) {
  selected.value = new Map();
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
      <div class="web-engine__row">
        <strong>{{ state.ready ? plugin.model : speech ? text.voice : text.filters }}</strong>
        <span v-if="!state.loading && !missingVoice" role="status">{{ text.ready }}</span>
      </div>
      <p>{{ speech ? text.speech : text.moderation }}</p>
      <p v-if="missingVoice">{{ actionMessages(locale).noVoice }}</p>
      <section>
        <strong>{{ text.optional }}</strong>
        <div class="web-engine__row">
          <a :href="plugin.modelUrl" target="_blank" rel="noopener noreferrer">{{ plugin.model }}</a>
          <span>{{ Math.ceil(plugin.size / 1000000) }} MB</span>
          <a :href="plugin.licenseUrl" target="_blank" rel="noopener noreferrer">{{ plugin.license }}</a>
        </div>
        <p v-if="!speech">{{ text.match }}</p>
        <div v-if="state.ready || state.loading" class="web-engine__row">
          <template v-if="state.loading">
            <progress :value="state.progress" max="100" :aria-label="plugin.model" />
            {{ state.progress }}%
          </template>
          <BaseButton :disabled="testing" @click="unload">{{ state.loading ? text.cancel : text.unload }}</BaseButton>
        </div>
        <template v-else-if="supported">
          <div class="web-engine__row">
            <BaseButton @click="load()"><template #icon><IconDownload /></template>{{ text.download }}</BaseButton>
            <BaseButton @click="fileInput?.click()"><template #icon><IconFolder /></template>{{ text.local }}</BaseButton>
            <input ref="files" type="file" multiple hidden :aria-label="text.local" @change="choose">
          </div>
          <details :open="selected.size > 0">
            <summary>{{ text.local }} · {{ selected.size }} / {{ plugin.files.length }}</summary>
            <code v-for="file in missing" :key="file.name">{{ file.name }}</code>
          </details>
        </template>
        <p v-else>{{ text.unsupported }}</p>
      </section>
      <div v-if="speech || state.ready" class="web-engine__row">
        <label class="web-field">{{ text.message }}
          <BaseTextField v-model="preview" :maxlength="speech ? 240 : 220" :aria-label="text.message" />
        </label>
        <BaseButton variant="primary" :disabled="state.loading || state.busy || missingVoice || testing || !preview.trim()" @click="test">
          <template #icon><IconPlay /></template>{{ text.test }}
        </BaseButton>
      </div>
      <p v-if="result" role="status">{{ result }}</p>
      <p v-if="state.failed || error" role="alert">{{ error || text.error }}</p>
      <div class="web-engine__row">
        <BaseButton variant="ghost" :disabled="busy" @click="emit('remove')">{{ text.uninstall }}</BaseButton>
        <BaseButton @click="emit('close')">{{ text.done }}</BaseButton>
      </div>
    </div>
  </BaseDialog>
</template>
