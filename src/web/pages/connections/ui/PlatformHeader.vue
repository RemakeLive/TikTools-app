<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import BasePanel from '@/shared/ui/panel/BasePanel.vue';
import BaseButton from '@/shared/ui/button/BaseButton.vue';
import IconGear from '@/shared/ui/icon/icons/IconGear.vue';

defineProps<{
  platforms: { id: string; name: string }[];
  selected: string;
  canManage: boolean;
}>();

defineEmits<{ select: [id: string]; manage: [] }>();
const { t } = useI18n();
</script>

<template>
  <BasePanel :title="t('providers.title')" class="connections-page__platforms min-w-0 min-[1050px]:min-h-[22rem]">
    <nav class="connections-platforms__nav grid gap-[var(--space-2)]" :aria-label="t('providers.title')">
      <BaseButton
        v-for="platform in platforms"
        :key="platform.id"
        class="justify-start"
        :variant="selected === platform.id ? 'primary' : 'ghost'"
        :pressed="selected === platform.id"
        @click="$emit('select', platform.id)"
      >
        {{ platform.name }}
      </BaseButton>
    </nav>
    <template v-if="canManage" #footer>
      <BaseButton class="connections-platforms__manage justify-start" variant="ghost" aria-haspopup="dialog" @click="$emit('manage')">
        <template #icon><IconGear /></template>
        {{ t('providers.add') }}
      </BaseButton>
    </template>
  </BasePanel>
</template>
