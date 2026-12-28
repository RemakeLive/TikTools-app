<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue';
import BaseButton from '@/shared/ui/button/BaseButton.vue';
import BaseIconButton from '@/shared/ui/button/BaseIconButton.vue';
import IconDownload from '@/shared/ui/icon/icons/IconDownload.vue';
import IconPlus from '@/shared/ui/icon/icons/IconPlus.vue';
import BaseMenu from '@/shared/ui/menu/BaseMenu.vue';
import BaseSearchSelect from '@/shared/ui/search-select/BaseSearchSelect.vue';
import type { StageCopy } from './stage-copy.ts';

const props = defineProps<{
  text: StageCopy;
  projects: readonly { id: string; revision: number; available: boolean }[];
  selected: string;
  busy: boolean;
  valid: boolean;
  desktop: boolean;
}>();
defineEmits<{ select: [id: string]; create: [caption: boolean]; download: [] }>();
const anchor = useTemplateRef('anchor');
const open = ref(false);
const options = computed(() => props.projects.map(item => ({
  value: item.id,
  label: item.id + ' · r' + item.revision,
  disabled: !item.available,
  detail: item.available ? undefined : props.text.stageUnsupported,
})));
const types = computed(() => [
  { id: 'card', label: props.text.newOverlay },
  { id: 'caption', label: props.text.newCaption },
]);
</script>

<template>
  <nav class="web-stage__projects" data-guide="stage-projects" :aria-label="text.stageProjects">
    <BaseSearchSelect
      :model-value="selected" :options="options" :aria-label="text.stageProjects"
      :placeholder="text.stageProjects" :disabled="busy || !projects.length" @update:model-value="$emit('select', $event)"
    />
    <span ref="anchor">
      <BaseButton :disabled="busy" aria-haspopup="menu" :aria-expanded="open" @click="open = !open">
        <template #icon><IconPlus /></template>{{ text.newProject }}
      </BaseButton>
    </span>
    <BaseMenu
      v-model:open="open" :anchor="anchor" :items="types" focus-first placement="bottom-end"
      @select="$emit('create', $event.id === 'caption')"
    />
    <BaseIconButton v-if="desktop" :label="text.desktopFile" :disabled="busy || !valid" @click="$emit('download')">
      <IconDownload />
    </BaseIconButton>
  </nav>
</template>
