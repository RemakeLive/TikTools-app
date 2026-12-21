<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { TutorialCard } from '@remakelive/ui';
import type { LocalizedTutorialEntry, TutorialCategory } from '../../model/tutorial-catalog.ts';
import BaseEmptyState from '@/shared/ui/empty-state/BaseEmptyState.vue';
import EntryCard from './TutorialCard.vue';
import { tutorialToneClass } from './tutorial-tone.ts';
import type { TutorialCategorySummary } from '../../model/tutorial-catalog-types.ts';

defineProps<{
  categories: readonly TutorialCategorySummary[];
  searching: boolean;
  results: readonly LocalizedTutorialEntry[];
}>();
const emit = defineEmits<{
  openCategory: [category: TutorialCategory];
  openTutorial: [id: LocalizedTutorialEntry['id']];
}>();
const { t } = useI18n();
</script>

<template>
  <section
    class="tutorial-catalog__screen tutorial-catalog__screen--catalog"
    :aria-label="t('guides.catalog.screens.catalog')"
  >
    <div
      v-if="searching"
      class="tutorial-catalog__grid"
    >
      <EntryCard
        v-for="entry in results"
        :key="entry.id"
        :entry="entry"
        @open="emit('openTutorial', $event)"
      />
      <BaseEmptyState
        v-if="!results.length"
        class="tutorial-catalog__empty"
        :title="t('guides.catalog.empty')"
      />
    </div>

    <div
      v-else
      class="tutorial-catalog__categories"
    >
      <TutorialCard
        v-for="category in categories"
        :key="category.id"
        :title="category.label"
        :icon="category.icon"
        color="var(--tutorial-accent)"
        :meta="t('guides.catalog.guides', category.count)"
        class="tutorial-catalog__category-card"
        :class="tutorialToneClass(category.id)"
        @click="emit('openCategory', category.id)"
      />
    </div>
  </section>
</template>
