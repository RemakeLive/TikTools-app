<script setup lang="ts">
import { inject } from 'vue';
import { providerGuideKey } from '@/entities/connection/lib/provider-guide.ts';
import { useI18n } from 'vue-i18n';
import BasePanel from '@/shared/ui/panel/BasePanel.vue';
import BaseButton from '@/shared/ui/button/BaseButton.vue';
import IconPlus from '@/shared/ui/icon/icons/IconPlus.vue';
import IconLink from '@/shared/ui/icon/icons/IconLink.vue';
import IconGear from '@/shared/ui/icon/icons/IconGear.vue';

defineProps<{
  platforms: { id: string; name: string }[];
  selected: string;
  canManage: boolean;
}>();

defineEmits<{ select: [id: string]; manage: [] }>();
const { t } = useI18n();
const providerGuide = inject(providerGuideKey, null);
</script>

<template>
  <header
    v-if="platforms.length <= 1"
    class="connections-page__platforms col-span-full flex min-w-0 flex-wrap items-center justify-between gap-[var(--space-3)]"
  >
    <strong class="flex min-w-0 items-center gap-[var(--space-2)]">
      <IconLink aria-hidden="true" />
      <span class="truncate">{{ platforms[0]?.name ?? t('providers.title') }}</span>
    </strong>
    <BaseButton v-if="canManage" class="connections-platforms__manage" aria-haspopup="dialog" @click="$emit('manage')">
      <template #icon><IconPlus /></template>
      {{ t('providers.add') }}
    </BaseButton>
    <component v-else-if="providerGuide" :is="providerGuide" />
  </header>
  <BasePanel v-else :title="t('providers.title')" class="connections-page__platforms min-w-0 min-[1050px]:min-h-[22rem]">
    <nav class="connections-platforms__nav grid gap-[var(--space-2)]" :aria-label="t('providers.title')">
      <BaseButton
        v-for="platform in platforms"
        :key="platform.id"
        class="justify-start"
        :variant="selected === platform.id ? 'default' : 'ghost'"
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
