<script setup lang="ts">
import BaseButton from '@/shared/ui/button/BaseButton.vue';
import IconEye from '@/shared/ui/icon/icons/IconEye.vue';
import IconPlay from '@/shared/ui/icon/icons/IconPlay.vue';
import IconVideo from '@/shared/ui/icon/icons/IconVideo.vue';
import type { StageCopy } from './stage-copy.ts';

defineProps<{
  text: StageCopy;
  previewSrc: string;
  outputSrc: string;
  outputReady: boolean;
  playing: boolean;
  invalid: boolean;
  canTest: boolean;
  caption?: boolean;
}>();
defineEmits<{ load: []; test: [] }>();
</script>

<template>
  <div class="web-stage__players" data-guide="stage-players">
    <figure>
      <figcaption><IconEye />{{ text.preview }}</figcaption>
      <div class="web-stage__screen">
        <iframe
          data-plugin-frame class="web-frame" :title="caption ? text.declarativeTitle : text.pluginFrame"
          sandbox="allow-scripts" referrerpolicy="no-referrer" :src="previewSrc" @load="$emit('load')"
        />
        <p v-if="invalid" class="web-stage__idle">{{ text.missing }}</p>
      </div>
    </figure>
    <figure>
      <figcaption>
        <IconVideo />{{ text.obsOutput }}
        <span data-overlay-test data-guide="stage-test">
          <BaseButton variant="primary" :disabled="!canTest" @click="$emit('test')">
            <template #icon><IconPlay /></template>
            {{ text.test }}
          </BaseButton>
        </span>
      </figcaption>
      <div class="web-stage__screen">
        <iframe
          v-if="outputSrc" :key="outputSrc" data-overlay-preview class="web-frame" :title="text.overlayPreview"
          referrerpolicy="no-referrer" :src="outputSrc" @load="$emit('load')"
        />
        <div v-if="!playing" class="web-stage__idle" data-stage-idle>
          <IconVideo :size="24" />
          <strong>{{ !outputSrc ? text.overlayRevoked : outputReady ? text.idle : text.connecting }}</strong>
          <span v-if="outputReady">{{ text.testHint }}</span>
        </div>
      </div>
    </figure>
  </div>
</template>
