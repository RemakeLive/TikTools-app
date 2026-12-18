<script setup lang="ts">
import { JsonView } from '@remakelive/ui/advanced';
import { DEFAULT_TREE_DEPTH } from './json-tree.ts';
import { DEFAULT_MAX_CHARS, DEFAULT_MAX_LINES } from './json-tokens.ts';

const props = withDefaults(
  defineProps<{
    /** Any JSON-serializable value. Ignored when `source` is given. */
    value?: unknown;
    /** Raw JSON text. Invalid JSON is shown as plain text instead of failing. */
    source?: string;
    /** Accessible name of the scrollable region. Defaults to a generic "JSON document". */
    label?: string;
    lineNumbers?: boolean;
    /** Show the code / tree switch. */
    switchable?: boolean;
    /** Show the copy button. */
    copyable?: boolean;
    /** CSS length (or pixels) after which the area scrolls. */
    maxHeight?: string | number;
    /** Lines kept before the output is cut with a notice. */
    maxLines?: number;
    maxChars?: number;
    /** Print object keys in code order so equal documents look identical. */
    sortKeys?: boolean;
    /** Deepest level the tree can expand; deeper containers stay summaries. */
    treeDepth?: number;
  }>(),
  {
    value: undefined,
    source: undefined,
    label: undefined,
    copyable: true,
    maxHeight: undefined,
    maxLines: DEFAULT_MAX_LINES,
    maxChars: DEFAULT_MAX_CHARS,
    treeDepth: DEFAULT_TREE_DEPTH,
  },
);

const emit = defineEmits<{ copy: [text: string] }>();

const mode = defineModel<'code' | 'tree'>('mode', { default: 'code' });

const wrap = defineModel<boolean>('wrap', { default: true });
</script>

<template>
  <JsonView v-bind="props" v-model:mode="mode" v-model:wrap="wrap" @copy="emit('copy', $event)" />
</template>
