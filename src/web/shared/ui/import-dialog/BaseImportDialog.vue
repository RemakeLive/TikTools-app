<script setup lang="ts">
import { ImportDialog } from '@remakelive/ui/advanced';
import { MANUAL_IMPORT_TAB, type ImportDialogLabels, type ImportTab, type StagedImportItem } from './import-types.ts';

const props = withDefaults(
  defineProps<{
    title: string;
    width?: number;
    tabs: readonly ImportTab[];
    /** Hides the tab bar, for a step that replaces the whole body (a form for the chosen item). */
    hideTabs?: boolean;
    /** Value of the tab shown by the drop zone. */
    manualTab?: string;
    /** File types the picker offers. */
    accept?: string;
    /** Largest accepted file or pasted text, in bytes. */
    maxBytes?: number;
    staged?: readonly StagedImportItem[];
    /** Where the staged items came from (a file name or the clipboard). */
    stagedSource?: string;
    /** Importing, or the owner is busy: the drop zone and the import button are disabled. */
    busy?: boolean;
    /** Problems to show; each one is announced. */
    errors?: readonly string[];
    /** Confirmation shown after a successful import. */
    success?: string;
    /** Text of the import button; defaults to "Import". */
    importLabel?: string;
    labels?: ImportDialogLabels;
  }>(),
  {
    width: 720,
    hideTabs: false,
    manualTab: MANUAL_IMPORT_TAB,
    accept: '.json,application/json',
    maxBytes: undefined,
    staged: () => [],
    stagedSource: '',
    busy: false,
    errors: () => [],
    success: '',
    importLabel: '',
    labels: () => ({}),
  },
);

const emit = defineEmits<{
  /** Text read from a file, a drop or the clipboard, with its source name. */
  content: [text: string, source: string];
  /** The file could not be read or exceeds the limit. */
  error: [message: string];
  /** The staged items were cleared. */
  clear: [];
  /** The user confirmed the import of the staged items. */
  import: [];
}>();

const open = defineModel<boolean>('open', { default: false });

const tab = defineModel<string>('tab', { required: true });
</script>

<template>
  <ImportDialog
    v-bind="props"
    v-model:open="open"
    v-model:tab="tab"
    @content="(text, source) => emit('content', text, source)"
    @error="emit('error', $event)"
    @clear="emit('clear')"
    @import="emit('import')"
  >
    <template v-if="$slots['manual-lead']" #manual-lead><slot name="manual-lead" /></template>
    <template v-if="$slots.item" #item="{ item }"><slot name="item" :item="item" /></template>
    <template v-if="$slots['staged-extra']" #staged-extra><slot name="staged-extra" /></template>
    <template v-if="$slots.footer" #footer="{ tab }"><slot name="footer" :tab="tab" /></template>
    <template
      v-for="tab in Object.keys($slots).filter(name => !['manual-lead', 'item', 'staged-extra', 'footer'].includes(name))"
      #[tab]="slotProps"
    >
      <slot :name="tab" v-bind="slotProps" />
    </template>
  </ImportDialog>
</template>
