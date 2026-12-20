<script setup lang="ts">
import { JsonDiff } from '@remakelive/ui/advanced';
import { DEFAULT_MAX_LINES } from './json-tokens.ts';

const props = withDefaults(
  defineProps<{
    /** The older version. `undefined` means the document did not exist. */
    before?: unknown;
    /** The newer version. `undefined` means the document no longer exists. */
    after?: unknown;
    /** Heading of the old column in side-by-side layout. */
    beforeLabel?: string;
    afterLabel?: string;
    /** Accessible name of the scrollable region. */
    label?: string;
    /** Show the unified / side-by-side switch. */
    switchable?: boolean;
    /** Unchanged lines kept around each change before a run is folded. */
    context?: number;
    maxHeight?: string | number;
    /** Lines kept per side before the diff covers only the start of the documents. */
    maxLines?: number;
    /** Compare objects with their keys sorted, so reordering is not a change. */
    sortKeys?: boolean;
  }>(),
  {
    before: undefined, after: undefined, beforeLabel: undefined, afterLabel: undefined,
    label: undefined, context: 3, maxHeight: undefined, maxLines: DEFAULT_MAX_LINES,
  },
);

const layout = defineModel<'unified' | 'side-by-side'>('layout', { default: 'unified' });
</script>

<template>
  <JsonDiff v-bind="props" v-model:layout="layout" />
</template>
