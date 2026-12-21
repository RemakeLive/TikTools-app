<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { TutorialCard } from '@remakelive/ui';
import { tagIcons, type LocalizedTutorialEntry, type TutorialTag } from '../../model/tutorial-catalog.ts';
import { contextualTutorialTitle } from './tutorial-title.ts';
import { tutorialToneClass } from './tutorial-tone.ts';

const props = withDefaults(defineProps<{
  entry: LocalizedTutorialEntry;
  featured?: boolean;
  activeTag?: 'all' | TutorialTag;
  /** Lets the category screen omit the redundant category prefix from overview titles. */
  categoryLabel?: string;
}>(), { featured: false, activeTag: 'all', categoryLabel: undefined });

const emit = defineEmits<{ open: [id: LocalizedTutorialEntry['id']] }>();
const { t } = useI18n();
const visibleTags = computed(() => props.entry.tags.filter((tag) => tag !== props.entry.category && tag !== props.activeTag && tagIcons[tag] !== props.entry.icon));
const displayTitle = computed(() => contextualTutorialTitle(props.entry.title, props.categoryLabel));
const toneClass = computed(() => tutorialToneClass(props.entry.id));
</script>

<template>
  <TutorialCard
    :title="displayTitle"
    :description="entry.description"
    :icon="entry.icon"
    color="var(--tutorial-accent)"
    :meta="t('guides.catalog.steps', entry.steps.length)"
    class="tutorial-catalog__card"
    :class="[toneClass, { 'tutorial-catalog__card--featured': props.featured }]"
    :data-tutorial-id="entry.id"
    @click="emit('open', entry.id)"
  >
    <template #aside>
      <span
        v-if="visibleTags.length"
        class="tutorial-catalog__tag-icons"
      >
        <span
          v-for="tag in visibleTags"
          :key="tag"
          class="tutorial-catalog__tag-icon"
          :class="`tutorial-catalog__tag-icon--${tag}`"
          :aria-label="t(`guides.catalog.tags.${tag}`)"
          :title="t(`guides.catalog.tags.${tag}`)"
        >
          <component
            :is="tagIcons[tag]"
            :size="12"
          />
        </span>
      </span>
    </template>
  </TutorialCard>
</template>
