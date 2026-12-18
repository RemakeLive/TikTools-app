<script setup lang="ts">
import { EditorWorkspace } from '@remakelive/ui';

const Workspace = EditorWorkspace;
const props = withDefaults(
  defineProps<{
    storageKey: string;
    sidebarResizeLabel: string;
    inspectorResizeLabel: string;
    initialLeftWidth?: number;
    initialRightWidth?: number;
    /** Collapsing a panel removes its track so the canvas takes the space. */
    sidebarOpen?: boolean;
    centerOpen?: boolean;
    inspectorOpen?: boolean;
  }>(),
  { initialLeftWidth: 220, initialRightWidth: 340, sidebarOpen: true, centerOpen: true, inspectorOpen: true },
);
</script>

<template>
  <Workspace v-bind="props" storage-prefix="tiktools.editor-workspace">
    <template v-if="$slots.sidebar" #sidebar>
      <slot name="sidebar" />
    </template>
    <template v-if="$slots.canvas" #canvas>
      <slot name="canvas" />
    </template>
    <template v-if="$slots.inspector" #inspector>
      <slot name="inspector" />
    </template>
    <template v-if="$slots['canvas-toolbar']" #canvas-toolbar>
      <slot name="canvas-toolbar" />
    </template>
    <template v-if="$slots['canvas-status']" #canvas-status>
      <slot name="canvas-status" />
    </template>
  </Workspace>
</template>
