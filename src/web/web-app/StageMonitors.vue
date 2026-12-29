<script setup lang="ts">
import { computed, ref } from 'vue';
import BaseButton from '@/shared/ui/button/BaseButton.vue';
import IconEye from '@/shared/ui/icon/icons/IconEye.vue';
import IconPlay from '@/shared/ui/icon/icons/IconPlay.vue';
import IconVideo from '@/shared/ui/icon/icons/IconVideo.vue';
import BaseTabs from '@/shared/ui/tabs/BaseTabs.vue';
import type { TabOption } from '@/shared/ui/tabs/tab-types.ts';
import type { StageCopy } from './stage-copy.ts';

const props = defineProps<{
  text: StageCopy;
  previewSrc: string;
  outputSrc: string;
  outputReady: boolean;
  playing: boolean;
  invalid: boolean;
  canTest: boolean;
}>();
defineEmits<{ load: []; test: [] }>();
type Monitor = 'preview' | 'output';
const view = ref<Monitor>('preview');
const tabs = computed<TabOption<Monitor>[]>(() => [
  { value: 'preview', label: props.text.preview, icon: IconEye },
  { value: 'output', label: props.text.overlayOutput, icon: IconVideo },
]);
</script>

<template>
  <div class="web-stage__players" data-guide="stage-players">
    <BaseTabs v-model="view" :tabs="tabs" :label="text.stageAlerts">
      <div class="web-stage__screen">
        <!-- Keep both renderers mounted so switching views never restarts the relay or the 3D canvas. -->
        <iframe
          v-show="view === 'preview'" data-plugin-frame class="web-frame" :title="text.pluginFrame"
          sandbox="allow-scripts" referrerpolicy="no-referrer" :src="previewSrc" @load="$emit('load')"
        />
        <iframe
          v-if="outputSrc" v-show="view === 'output'" :key="outputSrc" data-overlay-preview
          class="web-frame" :title="text.overlayPreview" referrerpolicy="no-referrer" :src="outputSrc" @load="$emit('load')"
        />
        <p v-if="view === 'preview' && invalid" class="web-stage__idle">{{ text.missing }}</p>
        <div v-if="view === 'output' && !playing" class="web-stage__idle" data-stage-idle>
          <IconVideo :size="24" />
          <strong>{{ !outputSrc ? text.overlayRevoked : outputReady ? text.idle : text.connecting }}</strong>
        </div>
      </div>
    </BaseTabs>
    <div class="web-stage__test" data-guide="stage-test">
      <p>{{ text.testHint }}</p>
      <span data-overlay-test>
        <BaseButton :disabled="!canTest" @click="$emit('test')">
          <template #icon><IconPlay /></template>
          {{ text.test }}
        </BaseButton>
      </span>
    </div>
  </div>
</template>
