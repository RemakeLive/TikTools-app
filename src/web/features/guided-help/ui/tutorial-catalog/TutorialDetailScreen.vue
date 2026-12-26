<script setup lang="ts">
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import BaseButton from '@/shared/ui/button/BaseButton.vue';
import IconChevronLeft from '@/shared/ui/icon/icons/IconChevronLeft.vue';
import type { LocalizedTutorialEntry } from '../../model/tutorial-catalog.ts';
import { TutorialFrame, TutorialPreview, TutorialSteps } from '@remakelive/ui';
import SandboxedTutorialFrame from './SandboxedTutorialFrame.vue';
import { contextualTutorialTitle } from './tutorial-title.ts';
import { tutorialToneClass } from './tutorial-tone.ts';

const props = withDefaults(defineProps<{
  entry: LocalizedTutorialEntry;
  startable: boolean;
  previewUrl?: (id: string) => string;
  categoryLabel?: string;
}>(), { previewUrl: undefined, categoryLabel: undefined });
const emit = defineEmits<{
  back: [];
  start: [id: LocalizedTutorialEntry['id']];
  prepareRequirement: [id: LocalizedTutorialEntry['id']];
}>();
const { t } = useI18n();
const activeStep = ref(0);
const displayTitle = computed(() => contextualTutorialTitle(props.entry.title, props.categoryLabel));
const toneClass = computed(() => tutorialToneClass(props.entry.id));
const current = computed(() => props.entry.steps[activeStep.value]);
// The shared TutorialFrame synchronizes only same-origin documents. A docs
// sandbox gives both the demo and its nested preview distinct opaque origins.
const PreviewFrame = window.origin === 'null' && window.parent !== window ? SandboxedTutorialFrame : TutorialFrame;
const preview = computed(() => {
  const src = props.previewUrl?.(props.entry.id);
  if (!src) return '';
  try {
    const url = new URL(src, location.href);
    return url.origin === location.origin ? url.href : '';
  } catch { return ''; }
});
</script>

<template>
  <section
    class="tutorial-catalog__detail tutorial-catalog__screen tutorial-catalog__screen--detail"
    :class="toneClass"
    :aria-label="entry.title"
    tabindex="-1"
  >
    <header class="tutorial-catalog__detail-head">
      <BaseButton
        variant="ghost"
        class="tutorial-catalog__back"
        :aria-label="t('guides.catalog.back')"
        @click="emit('back')"
      >
        <template #icon>
          <IconChevronLeft :size="14" />
        </template>
        {{ t('guides.catalog.back') }}
      </BaseButton>
      <div class="tutorial-catalog__detail-copy">
        <div class="tutorial-catalog__detail-title">
          <h3>{{ displayTitle }}</h3>
          <span class="tutorial-catalog__detail-icon">
            <component
              :is="entry.icon"
              :size="14"
            />
          </span>
        </div>
        <p>{{ entry.description }}</p>
        <p
          v-if="entry.requirementsMet === false"
          class="tutorial-catalog__requirement"
        >
          {{ t('guides.catalog.requirements.existingAction') }}
        </p>
      </div>
      <BaseButton
        v-if="entry.requirementsMet === false && props.startable"
        class="tutorial-catalog__requirement-action"
        @click="emit('prepareRequirement', entry.id)"
      >
        {{ t('guides.catalog.requirements.showCreation') }}
      </BaseButton>
      <BaseButton
        v-if="props.startable"
        variant="primary"
        class="tutorial-catalog__start"
        :disabled="entry.requirementsMet === false"
        @click="emit('start', entry.id)"
      >
        {{ t('guides.catalog.start') }}
      </BaseButton>
    </header>

    <div class="tutorial-catalog__detail-layout">
      <TutorialSteps
        v-model="activeStep"
        interactive
        :steps="entry.steps.map(step => step.title)"
        :label="t('guides.catalog.steps', entry.steps.length)"
      />
      <PreviewFrame
        v-if="preview"
        :key="preview"
        v-model:index="activeStep"
        :src="preview"
        :step-ids="entry.steps.map(step => step.id)"
        :title="entry.title"
        :labels="{
          preview: t('guides.catalog.demoPreview'),
          full: t('guides.catalog.full'),
          exit: t('guides.catalog.exit'),
          reset: t('guides.catalog.reset'),
          open: t('guides.catalog.open'),
          closed: t('guides.catalog.closed'),
          failed: t('guides.catalog.failed'),
        }"
      />
      <TutorialPreview
        v-else-if="current"
        :title="current.title"
        :label="t('guides.catalog.stepPreview')"
      >
        <p aria-live="polite">{{ current.description }}</p>
        <div class="tutorial-step-preview__controls">
          <BaseButton :disabled="activeStep === 0" @click="activeStep--">{{ t('guides.previous') }}</BaseButton>
          <BaseButton :disabled="activeStep >= entry.steps.length - 1" @click="activeStep++">{{ t('guides.next') }}</BaseButton>
        </div>
      </TutorialPreview>
    </div>
  </section>
</template>
