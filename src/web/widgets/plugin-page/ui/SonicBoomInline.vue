<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, useId } from 'vue';
import { useI18n } from 'vue-i18n';
import BaseTextArea from '@/shared/ui/text-area/BaseTextArea.vue';
import BaseButton from '@/shared/ui/button/BaseButton.vue';
import type { BrokerBackend } from '@/entities/plugin/api/plugin-webview-host.ts';
import {
  createSonicBoomInline,
  SONICBOOM_CONTROLS,
  type SonicBoomControl,
} from '@/entities/plugin/lib/sonicboom-inline.ts';

const props = defineProps<{ backend: BrokerBackend }>();
const controller = new AbortController();
const sonic = createSonicBoomInline(props.backend, controller.signal);
const text = ref('');
const provider = ref('');
const voice = ref('');
const language = ref('en');
const providers = ref<Array<{ value: string; label: string }>>([]);
const voices = ref<Array<{ value: string; label: string }>>([]);
const busy = ref(false);
const status = ref('');
const failed = ref(false);
const { t } = useI18n();
const key = 'plugins.page.sonicBoomInline';
const textId = useId();

async function perform(operation: () => Promise<void>) {
  if (busy.value || controller.signal.aborted) return;
  busy.value = true;
  failed.value = false;
  status.value = '';
  try {
    await operation();
  } catch (error) {
    if (!controller.signal.aborted) {
      failed.value = true;
      status.value = error instanceof Error ? error.message : t(key + '.failed');
    }
  } finally {
    if (!controller.signal.aborted) busy.value = false;
  }
}

async function loadVoices(preferred = '') {
  voices.value = [];
  voice.value = '';
  if (!provider.value) return;
  voices.value = await sonic.voices(provider.value);
  voice.value = voices.value.find(option => option.value === preferred)?.value ?? voices.value[0]?.value ?? '';
}

function refresh() {
  void perform(async () => {
    const current = await sonic.load();
    providers.value = current.providers;
    provider.value = current.provider;
    language.value = current.language;
    await loadVoices(current.voice);
  });
}

function speak() {
  void perform(async () => {
    await sonic.speak(text.value, provider.value, voice.value, language.value);
    status.value = t(key + '.queued');
  });
}

function playback(action: SonicBoomControl) {
  void perform(async () => {
    await sonic.playback(action);
    status.value = t(key + '.accepted');
  });
}

onMounted(refresh);
onBeforeUnmount(() => controller.abort());
</script>

<template>
  <section class="sonicboom-inline" :aria-label="t(key + '.open')" :aria-busy="busy">
    <p>{{ t(key + '.settings') }}</p>
    <form @submit.prevent="speak">
      <label>
        {{ t(key + '.provider') }}
        <select v-model="provider" :disabled="busy || !providers.length" @change="perform(() => loadVoices())">
          <option v-for="option in providers" :key="option.value" :value="option.value">{{ option.label }}</option>
        </select>
      </label>
      <label>
        {{ t(key + '.voice') }}
        <select v-model="voice" :disabled="busy || !voices.length">
          <option v-for="option in voices" :key="option.value" :value="option.value">{{ option.label }}</option>
        </select>
      </label>
      <div class="sonicboom-inline__field">
        <label :for="textId">{{ t(key + '.text') }}</label>
        <BaseTextArea :id="textId" v-model="text" :rows="3" :max-length="500" />
      </div>
      <BaseButton type="submit" :disabled="busy || !text.trim() || !provider || !voice">{{ t(key + '.play') }}</BaseButton>
      <BaseButton type="button" :disabled="busy" @click="refresh">{{ t(key + '.refresh') }}</BaseButton>
    </form>
    <div class="sonicboom-inline__controls">
      <BaseButton v-for="action in SONICBOOM_CONTROLS" :key="action" type="button" :disabled="busy" @click="playback(action)">
        {{ t(key + '.' + action) }}
      </BaseButton>
    </div>
    <p v-if="status" :role="failed ? 'alert' : 'status'">{{ status }}</p>
  </section>
</template>

<style scoped>
.sonicboom-inline,
.sonicboom-inline form {
  display: grid;
  gap: 0.75rem;
}
.sonicboom-inline {
  max-width: 42rem;
  padding: 1rem;
}
.sonicboom-inline label,
.sonicboom-inline__field {
  display: grid;
  gap: 0.25rem;
}
.sonicboom-inline__controls {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}
</style>
