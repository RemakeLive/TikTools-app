<script setup lang="ts">
import { computed, ref } from 'vue';
import BaseDialog from '@/shared/ui/dialog/BaseDialog.vue';
import BaseButton from '@/shared/ui/button/BaseButton.vue';
import type { DemoLocale } from '../scenarios.ts';
import { guideCopy } from './guide.ts';
import { stageVersion } from './release.ts';

const props = defineProps<{
  locale: DemoLocale;
  connected: boolean;
  installed: boolean;
  received?: string;
  connect: () => Promise<void>;
}>();
const emit = defineEmits<{ close: []; review: []; edit: []; replay: [] }>();
const t = computed(() => guideCopy[props.locale]);
const step = computed(() => !props.connected ? 0 : !props.installed ? 1 : props.received ? 3 : 2);
const busy = ref(false);
const failed = ref(false);

async function advance() {
  if (step.value === 1) return emit('review');
  if (step.value === 2) return emit('edit');
  if (step.value === 3) return emit('replay');
  busy.value = true;
  failed.value = false;
  try { await props.connect(); }
  catch { failed.value = true; }
  finally { busy.value = false; }
}
</script>

<template>
  <Teleport to="body">
    <BaseDialog :open="true" :title="t.title" :width="470" @update:open="emit('close')">
      <div class="demo-alert-setup">
        <strong>Stage Alerts · {{ stageVersion }}</strong>
        <ol>
          <li v-for="(label, index) in t.steps" :key="label" :aria-current="index === step ? 'step' : undefined">
            <span>{{ index < step || step === 3 ? '✓' : index + 1 }}</span>{{ label }}
          </li>
        </ol>
        <p aria-live="polite">{{ failed ? t.retry : [t.intro, t.review, t.test, received][step] }}</p>
        <BaseButton variant="primary" :disabled="busy" @click="advance">{{ step === 3 ? t.replay : t.steps[step] }}</BaseButton>
        <BaseButton v-if="step === 3" @click="emit('edit')">{{ t.steps[2] }}</BaseButton>
      </div>
    </BaseDialog>
  </Teleport>
</template>
