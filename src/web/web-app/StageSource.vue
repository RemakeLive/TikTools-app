<script setup lang="ts">
import { nextTick, ref, useTemplateRef, watch } from 'vue';
import BaseButton from '@/shared/ui/button/BaseButton.vue';
import BaseTextField from '@/shared/ui/text-field/BaseTextField.vue';
import IconCheck from '@/shared/ui/icon/icons/IconCheck.vue';
import IconCopy from '@/shared/ui/icon/icons/IconCopy.vue';
import IconLock from '@/shared/ui/icon/icons/IconLock.vue';
import type { StageCopy } from './stage-copy.ts';

const props = defineProps<{ text: StageCopy; url: string; busy: boolean; copied: boolean }>();
defineEmits<{ copy: []; rotate: []; revoke: [] }>();
const field = useTemplateRef('field');
const manual = ref(false);
watch(() => props.url, () => { manual.value = false; });

// Password controls block manual copy. Reveal only while the fallback selection has focus.
async function selectForCopy() {
  manual.value = true;
  await nextTick();
  field.value?.focus();
  field.value?.select();
}
defineExpose({ selectForCopy });
</script>

<template>
  <section class="web-stage__source" data-guide="stage-obs">
    <h3><IconLock />{{ text.source }}</h3>
    <div class="web-stage__address">
      <div v-if="url" data-overlay-url>
        <BaseTextField
          ref="field" :key="url" :model-value="url" readonly :aria-label="text.source"
          :type="manual ? 'text' : 'password'" autocomplete="off" spellcheck="false" revealable @blur="manual = false"
        />
      </div>
      <span data-overlay-copy>
        <BaseButton :disabled="busy" @click="$emit('copy')">
          <template #icon><IconCheck v-if="copied" /><IconCopy v-else /></template>
          {{ copied ? text.copied : url ? text.copyOverlay : text.newSource }}
        </BaseButton>
      </span>
    </div>
    <div class="web-stage__access">
      <p>{{ text.overlayHint }}</p>
      <span data-overlay-rotate>
        <BaseButton variant="ghost" :disabled="busy || !url" @click="$emit('rotate')">{{ text.rotateToken }}</BaseButton>
      </span>
      <span data-overlay-revoke>
        <BaseButton variant="ghost" :disabled="busy || !url" @click="$emit('revoke')">{{ text.revokeToken }}</BaseButton>
      </span>
    </div>
  </section>
</template>
