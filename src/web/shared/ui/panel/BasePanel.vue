<script setup lang="ts">
import { designEnabled, useDesignProps } from '@/shared/lib/design-props.ts';
import { computed, useId, useSlots } from 'vue';
import { BASE_PANEL_CLASSES } from './base-panel-classes.ts';

const props = defineProps<{
  title: string;
  subtitle?: string;
  flush?: boolean;
  headerLayout?: 'auto' | 'inline' | 'stacked';
}>();

const slots = useSlots();
const visual = designEnabled
  ? useDesignProps(props, {
    title: 'text',
    subtitle: 'text',
    headerLayout: ['auto', 'inline', 'stacked'],
    flush: 'switch',
  }, name => name !== 'subtitle' || !slots.subtitle)
  : props;

const titleId = useId();
// A panel embedded under a host heading passes an empty title; with no
// header content either, the empty header row only wastes space and
// squeezes the body (its tabs were clipped under the host tab bar).
const showHeader = computed(
  () =>
    Boolean(visual.title.trim())
    || Boolean(visual.subtitle)
    || Boolean(slots.leading || slots.status || slots.subtitle || slots.actions),
);
</script>

<template>
  <section
    class="base-panel"
    :class="`base-panel--${visual.headerLayout ?? 'auto'}`"
    :aria-labelledby="showHeader ? titleId : undefined"
  >
    <header
      v-if="showHeader"
      class="base-panel__header"
    >
      <slot name="leading" />
      <h2
        :id="titleId"
        class="base-panel__title"
      >
        {{ visual.title }}
      </h2>
      <span
        v-if="$slots.status"
        class="base-panel__status"
      >
        <slot name="status" />
      </span>
      <span
        v-if="visual.subtitle || $slots.subtitle"
        class="base-panel__subtitle"
      ><slot name="subtitle">{{ visual.subtitle }}</slot></span>
      <span
        v-if="$slots.actions"
        class="base-panel__actions"
      >
        <slot name="actions" />
      </span>
    </header>
    <div
      :class="[BASE_PANEL_CLASSES.body, { 'base-panel__body--flush': visual.flush }]"
    >
      <slot />
    </div>
    <footer
      v-if="$slots.footer"
      class="base-panel__footer"
    >
      <slot name="footer" />
    </footer>
  </section>
</template>
