<script setup lang="ts">
import { TextField } from '@remakelive/ui';
import { designEnabled, useDesignProps } from '@/shared/composables/design-props.ts';
import { useTemplateRef } from 'vue';
import { useI18n } from 'vue-i18n';
import type { ControlSize } from '../types.ts';

defineOptions({ inheritAttrs: false });

const props = withDefaults(
  defineProps<{
    type?: 'text' | 'password' | 'search' | 'email' | 'url';
    placeholder?: string;
    size?: ControlSize;
    disabled?: boolean;
    readonly?: boolean;
    invalid?: boolean;
    revealable?: boolean;
  }>(),
  { type: 'text', placeholder: undefined, size: 'md' },
);

const visual = designEnabled
  ? useDesignProps(props, { size: ['sm', 'md'], placeholder: 'text' })
  : props;

const model = defineModel<string>({ default: '' });
const input = useTemplateRef('input');
const { t } = useI18n();

defineExpose({
  focus: () => input.value?.focus(),
  select: () => input.value?.select(),
});
</script>

<template>
  <TextField
    ref="input"
    v-bind="$attrs"
    v-model="model"
    :type="type"
    :placeholder="visual.placeholder"
    :size="visual.size"
    :disabled="disabled"
    :readonly="readonly"
    :invalid="invalid"
    :revealable="revealable"
    :show-label="t('common.showValue')"
    :hide-label="t('common.hideValue')"
  >
    <template v-if="$slots.prefix" #prefix>
      <slot name="prefix" />
    </template>
    <template v-if="$slots.suffix" #suffix>
      <slot name="suffix" />
    </template>
  </TextField>
</template>
