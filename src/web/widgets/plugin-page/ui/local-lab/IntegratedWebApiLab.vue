<script setup lang="ts">
import { computed, onBeforeUnmount, ref, useId } from 'vue';

const id = useId();
const profile = ref('');
const intensity = ref(50);
const result = ref('');
const count = ref(0);
const report = ref('');
const output = computed(() => result.value || 'Ready to preview');
let frame = 0;
let timer = 0;

function preview(): void {
  count.value += 1;
  result.value = `${profile.value} · ${intensity.value}% · ${count.value}`;
}

async function checkApis(): Promise<void> {
  const reportItems: string[] = [];
  const reportCase = (name: string, ok: boolean) => reportItems.push(`${name}: ${ok ? 'OK' : 'unavailable'}`);
  const parsed = new DOMParser().parseFromString('<p>Connected</p>', 'text/html');
  reportCase('DOMParser', parsed.body.textContent === 'Connected');
  reportCase('URL', new URL('fixture', 'https://example.invalid/').pathname === '/fixture');
  reportCase('TextEncoder', new TextEncoder().encode('test').byteLength === 4);
  reportCase('Canvas', Boolean(document.createElement('canvas').getContext('2d')));
  reportCase('FormData', new FormData().get('missing') === null);
  reportCase('CustomEvent', new CustomEvent('local-test', { detail: 7 }).detail === 7);
  reportCase('AbortController', !new AbortController().signal.aborted);
  reportCase('Promise', await Promise.resolve(true));
  window.clearTimeout(timer);
  window.cancelAnimationFrame(frame);
  timer = window.setTimeout(() => {
    reportCase('Timer', true);
    frame = window.requestAnimationFrame(() => {
      reportCase('Animation frame', true);
      report.value = reportItems.join(' · ');
    });
  }, 0);
}

onBeforeUnmount(() => {
  window.clearTimeout(timer);
  window.cancelAnimationFrame(frame);
});
</script>

<template>
  <section class="lab" aria-label="Integrated Web API Lab">
    <p>Local fixture running as trusted Vue in TikTools’ document.</p>
    <form class="lab-form" @submit.prevent="preview">
      <label :for="`${id}-profile`">Profile name</label>
      <input :id="`${id}-profile`" v-model="profile">
      <label :for="`${id}-intensity`">Intensity</label>
      <input :id="`${id}-intensity`" v-model.number="intensity" type="range" min="0" max="100">
      <button type="submit">Preview profile</button>
      <output aria-live="polite">{{ output }}</output>
    </form>
    <button type="button" @click="checkApis">Check browser APIs</button>
    <output aria-live="polite" data-testid="native-api-report">{{ report }}</output>
  </section>
</template>

<style scoped>
.lab { display: grid; gap: 0.75rem; max-width: 32rem; padding: 1rem; }
.lab-form { display: grid; gap: 0.5rem; }
.lab output { display: block; }
</style>
