<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import BaseIconButton from '@/shared/ui/button/BaseIconButton.vue';
import BaseColorField from '@/shared/ui/color-field/BaseColorField.vue';
import BaseCompactSelect from '@/shared/ui/combo-box/BaseCompactSelect.vue';
import IconCode from '@/shared/ui/icon/icons/IconCode.vue';
import BaseSpinBox from '@/shared/ui/spin-box/BaseSpinBox.vue';
import BaseTextField from '@/shared/ui/text-field/BaseTextField.vue';
import { colorSwatch, lengthUnits, parseLength, type Editor } from './design-properties.ts';

const props = defineProps<{ editor: Editor; property: string; label: string; changed: boolean; measured?: string }>();
const value = defineModel<string>({ required: true });
const { t } = useI18n();
const raw = ref(props.editor.kind === 'length' && Boolean(value.value) && !parseLength(value.value));
const unitOptions = lengthUnits.map(unit => ({ value: unit, label: unit }));
const length = computed(() => parseLength(value.value));
const amount = computed({
  get: () => length.value?.amount ?? 0,
  set: (next: number) => { value.value = `${next}${length.value?.unit ?? 'px'}`; },
});
const unit = computed({
  get: () => length.value?.unit ?? 'px',
  set: (next: string) => { value.value = `${amount.value}${next}`; },
});
function toggleMode(): void {
  raw.value = !raw.value;
}

watch(value, () => {
  if (props.editor.kind === 'length' && value.value && !length.value) raw.value = true;
});

function commitRaw(event: Event) {
  if (event.target instanceof HTMLInputElement) {
    const next = event.target.value.trim();
    if (!next || CSS.supports(props.property, next)) value.value = next;
    else event.target.value = value.value;
  }
}

const swatch = computed({
  get: () => colorSwatch(props.measured || value.value),
  set: (next: string) => { value.value = next; },
});
const choiceOptions = computed(() => {
  if (props.editor.kind !== 'choice') return [];
  const options = [...props.editor.options];
  if (value.value && !options.includes(value.value)) options.unshift(value.value);
  return options.map(option => ({ value: option, label: option }));
});
</script>

<template>
  <div class="grid min-w-0 grid-cols-[minmax(0,2fr)_minmax(0,3fr)_auto] items-center gap-[var(--space-2)]">
    <span :class="changed ? 'text-[color:var(--color-text-accent)]' : ''" :title="value">{{ label }}</span>
    <BaseTextField
      v-if="raw || editor.kind === 'css'"
      :model-value="value"
      :aria-label="label"
      @change="commitRaw"
      @keydown.enter.prevent="commitRaw"
    />
    <div v-else-if="editor.kind === 'length'" class="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-[var(--space-2)]">
      <BaseSpinBox
        v-model="amount"
        :aria-label="label"
        :min="property === 'margin' ? undefined : 0"
        :step="unit === 'px' || unit === '%' ? 1 : 0.1"
        :precision="2"
      />
      <BaseCompactSelect v-model="unit" :options="unitOptions" :aria-label="label + ' · ' + t('designDevtools.unit')" />
    </div>
    <BaseColorField v-else-if="editor.kind === 'color'" v-model="swatch" :aria-label="label" />
    <BaseCompactSelect v-else v-model="value" class="justify-between" :options="choiceOptions" :aria-label="label" />
    <BaseIconButton
      v-if="editor.kind !== 'css'"
      size="sm"
      :label="label + ' · ' + t('designDevtools.cssMode')"
      :pressed="raw"
      @click="toggleMode"
    ><IconCode /></BaseIconButton>
    <span v-else class="w-[var(--control-height-sm)]" />
  </div>
</template>
