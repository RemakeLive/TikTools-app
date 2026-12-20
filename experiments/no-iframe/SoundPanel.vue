<script setup>
import { computed, ref, watch } from 'vue';
const tab = ref('Sound');
const volume = ref(50);
const changes = ref(0);
const display = computed(() => `${volume.value}%`);
watch(volume, () => changes.value++);
function preset() { volume.value = 70; tab.value = 'Sound'; }
</script>

<template>
  <section aria-label="Experimental plugin">
    <h1>Plugin audio</h1>
    <nav aria-label="Plugin pages">
      <button :aria-pressed="tab === 'Sound'" @click="tab = 'Sound'">Sound</button>
      <button :aria-pressed="tab === 'Presets'" @click="tab = 'Presets'">Presets</button>
    </nav>
    <div :hidden="tab !== 'Sound'">
      <label for="volume">Volume</label>
      <input id="volume" type="range" min="0" max="100" :value="volume" @input="volume = Number($event.target.value)">
      <output>{{ display }}</output>
      <p>Change count: {{ changes }}</p>
    </div>
    <div :hidden="tab !== 'Presets'">
      <button @click="preset">Apply 70% preset</button>
    </div>
  </section>
</template>
