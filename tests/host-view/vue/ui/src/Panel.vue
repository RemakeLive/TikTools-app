<script setup>
import { ref } from 'vue';

const summary = ref('Ready to preview');
const profile = ref('');
const intensity = ref('50');
const count = ref(0);

function changeName(event) {
  profile.value = event.target.value;
  summary.value = profile.value;
}
function changeIntensity(event) {
  intensity.value = event.target.value;
  summary.value = intensity.value + '%';
}
function preview() {
  count.value++;
  summary.value = profile.value + ' · ' + intensity.value + '% · ' + count.value;
}
</script>
<template>
<section class="panel" aria-label="Plugin preferences">
  <header><h2>Plugin preferences</h2><p>Preview your display profile.</p></header>
  <form>
    <label for="profile">Profile name</label>
    <input id="profile" @input="changeName" type="text" placeholder="Profile name">
    <label for="intensity">Intensity</label>
    <input id="intensity" @input="changeIntensity" type="range" min="0" max="100" value="50">
    <button id="preview" @click="preview">Preview profile</button>
    <output id="summary" aria-live="polite">{{ summary }}</output>
  </form>
</section>
</template>
<style>
.panel { max-width: 32rem; padding: 24px; border-width: 1px; border-color: #395674; border-style: solid; border-radius: 14px; background-color: #15283c; color: #edf5ff; font-family: sans-serif; }
form { display: grid; gap: 10px; }
button { color: #f1f8ff; background-color: #275ec1; padding: 10px; border-radius: 8px; }
input { display: block; }
</style>
