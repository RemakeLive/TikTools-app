<script setup lang="ts">
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import BaseButton from '@/shared/ui/button/BaseButton.vue';
import BaseColorField from '@/shared/ui/color-field/BaseColorField.vue';
import BaseCompactSelect from '@/shared/ui/combo-box/BaseCompactSelect.vue';
import IconCode from '@/shared/ui/icon/icons/IconCode.vue';
import BaseSpinBox from '@/shared/ui/spin-box/BaseSpinBox.vue';
import BaseTextField from '@/shared/ui/text-field/BaseTextField.vue';
import { colorSwatch, lengthUnits, parseLength, type Editor } from './design-properties.ts';

const props = defineProps<{ editor: Editor; measured: string }>();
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
  if (!raw.value && props.editor.kind === 'length' && !length.value) value.value = '0px';
}

const swatch = computed({
  get: () => colorSwatch(value.value),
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
  <div class="grid min-w-0 gap-[var(--space-2)]">
    <div class="flex items-center justify-between gap-[var(--space-2)]">
      <span>{{ t('designDevtools.value') }}</span>
      <BaseButton
        v-if="editor.kind !== 'css'"
        size="sm"
        variant="ghost"
        :pressed="raw"
        @click="toggleMode"
      >
        <template #icon><IconCode /></template>
        {{ t('designDevtools.cssMode') }}
      </BaseButton>
    </div>

    <BaseTextField
      v-if="raw || editor.kind === 'css'"
      v-model="value"
      :aria-label="t('designDevtools.value')"
      :placeholder="measured"
    />
    <div v-else-if="editor.kind === 'length'" class="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-[var(--space-2)]">
      <BaseSpinBox
        v-model="amount"
        :aria-label="t('designDevtools.value')"
        :step="unit === 'px' || unit === '%' ? 1 : 0.1"
        :precision="2"
        orientation="horizontal"
      />
      <BaseCompactSelect v-model="unit" :options="unitOptions" :aria-label="t('designDevtools.unit')" />
    </div>
    <BaseColorField v-else-if="editor.kind === 'color'" v-model="swatch" :aria-label="t('designDevtools.colorValue')" />
    <BaseCompactSelect v-else v-model="value" :options="choiceOptions" :aria-label="t('designDevtools.value')" />

    <p class="m-0 text-[color:var(--color-text-muted)] [overflow-wrap:anywhere]">
      {{ t('designDevtools.currentValue') }} <code>{{ measured || '—' }}</code>
    </p>
  </div>
</template>
