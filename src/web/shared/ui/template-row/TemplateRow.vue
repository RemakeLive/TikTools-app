<script setup lang="ts">
import { CatalogRow } from '@remakelive/ui';
import { useId, type Component } from 'vue';
import BaseButton from '../button/BaseButton.vue';
import IconChevronDown from '../icon/icons/IconChevronDown.vue';
import IconChevronRight from '../icon/icons/IconChevronRight.vue';
import IconLock from '../icon/icons/IconLock.vue';

withDefaults(defineProps<{
  label: string;
  buttonClass?: string;
  icon: Component;
  description: string;
  disabled?: boolean;
  expanded?: boolean;
}>(), { expanded: undefined });
defineEmits<{ open: [] }>();
const descriptionId = useId();
</script>

<template>
  <CatalogRow class="template-row__item" :title="label">
    <template #body>
      <BaseButton
        class="template-row"
        :class="buttonClass"
        variant="ghost"
        @click="$emit('open')"
        block
        :aria-label="label"
        :aria-describedby="descriptionId"
        :aria-expanded="expanded"
        :disabled="disabled"
      >
        <span class="template-row__icon" aria-hidden="true">
          <component :is="icon" :size="18" />
        </span>
        <span class="template-row__body">
          <span class="template-row__title">{{ label }}<slot name="badge" /></span>
          <span :id="descriptionId" class="template-row__detail">
            {{ description }}
            <slot />
          </span>
        </span>
        <component
          :is="disabled && expanded === undefined ? IconLock : expanded ? IconChevronDown : IconChevronRight"
          class="template-row__indicator"
          :size="16"
          aria-hidden="true"
        />
      </BaseButton>
      <slot name="detail" />
    </template>
  </CatalogRow>
</template>
