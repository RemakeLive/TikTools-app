<script setup lang="ts">
import { ref, shallowRef } from 'vue';
import type { Manifest } from '@tiktools/browser-inference/models';
import { formatBytes } from '@/shared/lib/format-bytes.ts';
import BaseDisclosure from '@/shared/ui/disclosure/BaseDisclosure.vue';
import BaseFilePicker from '@/shared/ui/file-upload/BaseFilePicker.vue';
import IconCheck from '@/shared/ui/icon/icons/IconCheck.vue';
import IconFile from '@/shared/ui/icon/icons/IconFile.vue';
import IconFolder from '@/shared/ui/icon/icons/IconFolder.vue';
import type { WebAppCopy } from './copy.ts';

const props = defineProps<{
  files: Manifest['files'];
  locale: string;
  text: WebAppCopy['inference'];
  disabled: boolean;
}>();
const emit = defineEmits<{ load: [files: File[]] }>();
const selected = shallowRef(new Map<string, File>());
const invalid = ref(false);

// Keep handles across selections. The worker verifies the contents before activating the model.
function choose(picked: File[]) {
  if (props.disabled) return;
  const files = new Map(selected.value);
  invalid.value = false;
  for (const file of picked) {
    if (props.files.some(item => item.name === file.name && item.size === file.size)) {
      files.set(file.name, file);
    } else {
      invalid.value = true;
    }
  }
  selected.value = files;
  if (files.size === props.files.length) emit('load', [...files.values()]);
}
</script>

<template>
  <BaseDisclosure class="web-engine__import">
    <template #summary>
      {{ text.manual }}
      <span v-if="selected.size" role="status">{{ selected.size }} / {{ files.length }}</span>
    </template>
    <div class="web-engine__row">
      <p>{{ text.importHint }}</p>
      <BaseFilePicker :label="text.local" :disabled="disabled" multiple @select="choose">
        <template #icon><IconFolder /></template>
      </BaseFilePicker>
    </div>
    <p v-if="invalid" role="alert">{{ text.invalidFile }}</p>
    <ul class="web-engine__files" :aria-label="text.manual">
      <li v-for="file in files" :key="file.name" :class="{ 'is-selected': selected.has(file.name) }">
        <span role="img" :aria-label="selected.has(file.name) ? text.selected : text.missing">
          <IconCheck v-if="selected.has(file.name)" :size="16" />
          <IconFile v-else :size="16" />
        </span>
        <span>{{ file.name }}</span>
        <span>{{ formatBytes(file.size, locale) }}</span>
      </li>
    </ul>
  </BaseDisclosure>
</template>
