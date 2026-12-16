<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import BaseButton from '@/shared/ui/button/BaseButton.vue';
import BaseSwitch from '@/shared/ui/switch/BaseSwitch.vue';

defineProps<{
  others: { id: string; name: string }[];
  enabled?: boolean | null;
  pending: boolean;
  open: () => void;
  select: (id: string) => void;
  toggle: (enabled: boolean) => void;
}>();
const { t } = useI18n();
</script>

<template>
  <nav
    class="connections-platforms__nav"
    :aria-label="t('providers.title')"
  >
    <BaseSwitch
      v-if="enabled != null"
      :model-value="enabled"
      :aria-label="t('providers.enabled')"
      :title="enabled ? t('providers.disableHint') : t('providers.enabled')"
      :disabled="pending"
      @update:model-value="toggle"
    />
    <BaseButton
      v-for="other in others"
      :key="other.id"
      size="sm"
      variant="ghost"
      @click="select(other.id)"
    >
      {{ other.name }}
    </BaseButton>
    <BaseButton
      size="sm"
      aria-haspopup="dialog"
      :aria-label="t('providers.add')"
      :title="t('providers.add')"
      @click="open"
    >
      +
    </BaseButton>
  </nav>
</template>
