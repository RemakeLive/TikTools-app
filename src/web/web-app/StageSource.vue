<script setup lang="ts">
import { nextTick, ref, useTemplateRef, watch } from 'vue';
import BaseDisclosure from '@/shared/ui/disclosure/BaseDisclosure.vue';
import BaseButton from '@/shared/ui/button/BaseButton.vue';
import BaseTextField from '@/shared/ui/text-field/BaseTextField.vue';
import IconCheck from '@/shared/ui/icon/icons/IconCheck.vue';
import IconCopy from '@/shared/ui/icon/icons/IconCopy.vue';
import IconLock from '@/shared/ui/icon/icons/IconLock.vue';
import type { StageCopy } from './stage-copy.ts';

const props = defineProps<{ text: StageCopy; url: string; busy: boolean; copied: boolean }>();
defineEmits<{ copy: []; rotate: []; revoke: [] }>();
const field = useTemplateRef('field');
const open = ref(false);
const manual = ref(false);
watch(() => props.url, () => { manual.value = false; });

// Password controls block manual copy. Reveal only while the fallback selection has focus.
async function selectForCopy() {
  open.value = true;
  manual.value = true;
  await nextTick();
  field.value?.focus();
  field.value?.select();
}
defineExpose({ selectForCopy });
</script>

<template>
  <BaseDisclosure v-model:open="open" class="web-stage__source" data-guide="stage-source">
    <template #summary><span class="web-stage__label"><IconLock />{{ text.source }}</span></template>
    <div class="web-stage__address">
      <div v-if="url" data-overlay-url>
        <BaseTextField
          ref="field" :key="open && !manual ? url : ''" :model-value="url" readonly :aria-label="text.source"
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
  </BaseDisclosure>
</template>
