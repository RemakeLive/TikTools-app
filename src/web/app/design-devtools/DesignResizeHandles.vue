<script setup lang="ts">
import { onBeforeUnmount, shallowRef, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import type { DesignTarget } from './selection.ts';
import type { useDesignHistory } from './use-design-history.ts';

type BeginResize = ReturnType<typeof useDesignHistory>['beginResize'];
type Axis = 'width' | 'height' | 'both';
const props = defineProps<{ target: DesignTarget; beginResize: BeginResize }>();
const { t } = useI18n();
const axes: Axis[] = ['width', 'height', 'both'];

function startSize(element: HTMLElement) {
  const style = getComputedStyle(element);
  const width = parseFloat(style.width);
  const height = parseFloat(style.height);
  return {
    width: Number.isFinite(width) ? width : element.offsetWidth,
    height: Number.isFinite(height) ? height : element.offsetHeight,
  };
}

function gesture(axis: Axis) {
  const start = startSize(props.target.element);
  const transaction = props.beginResize(props.target);
  return {
    move(dx: number, dy: number) {
      transaction.update(
        axis === 'height' || !dx ? undefined : Math.max(1, Math.round(start.width + dx)),
        axis === 'width' || !dy ? undefined : Math.max(1, Math.round(start.height + dy)),
      );
    },
    end: transaction.end,
  };
}

const drag = shallowRef<{
  pointerId: number;
  x: number;
  y: number;
  handle: HTMLElement;
  action: ReturnType<typeof gesture>;
}>();

function start(event: PointerEvent, axis: Axis) {
  if (drag.value || event.button !== 0 || !(event.currentTarget instanceof HTMLElement)) return;
  const handle = event.currentTarget;
  handle.setPointerCapture(event.pointerId);
  drag.value = { handle, pointerId: event.pointerId, x: event.clientX, y: event.clientY, action: gesture(axis) };
}

function move(event: PointerEvent) {
  const current = drag.value;
  if (current?.pointerId !== event.pointerId) return;
  current.action.move(event.clientX - current.x, event.clientY - current.y);
}

function end(cancel: boolean, event?: PointerEvent) {
  const current = drag.value;
  if (!current || (event && event.pointerId !== current.pointerId)) return;
  drag.value = undefined;
  current.action.end(cancel);
  if (current.handle.hasPointerCapture(current.pointerId)) current.handle.releasePointerCapture(current.pointerId);
}

function step(event: KeyboardEvent, axis: Axis) {
  const amount = event.shiftKey ? 10 : 1;
  const dx = axis === 'height' ? 0 : Number(event.key === 'ArrowRight') - Number(event.key === 'ArrowLeft');
  const dy = axis === 'width' ? 0 : Number(event.key === 'ArrowDown') - Number(event.key === 'ArrowUp');
  if (!dx && !dy) return;
  event.preventDefault();
  if (drag.value) return;
  const action = gesture(axis);
  action.move(dx * amount, dy * amount);
  action.end(false);
}

function cancel() {
  if (!drag.value) return false;
  end(true);
  return true;
}

watch(() => props.target, cancel);
onBeforeUnmount(cancel);
defineExpose({ cancel });
</script>

<template>
  <button
    v-for="axis in axes"
    :key="axis"
    type="button"
    :data-design-resize="axis"
    class="pointer-events-auto absolute grid h-[20px] w-[20px] touch-none select-none place-items-center border-0 bg-transparent p-0"
    :class="{
      'right-0 top-[50%] cursor-ew-resize [transform:translate(50%,-50%)]': axis === 'width',
      'bottom-0 left-[50%] cursor-ns-resize [transform:translate(-50%,50%)]': axis === 'height',
      'right-0 bottom-0 cursor-nwse-resize [transform:translate(50%,50%)]': axis === 'both',
    }"
    :aria-label="t(`designDevtools.handles.${axis}`)"
    :title="t(`designDevtools.handles.${axis}`)"
    @pointerdown.stop.prevent="start($event, axis)"
    @pointermove="move"
    @pointerup="end(false, $event)"
    @pointercancel="end(true, $event)"
    @lostpointercapture="end(true, $event)"
    @click.stop.prevent
    @keydown="step($event, axis)"
  >
    <span
      class="rounded-[var(--radius-sm)] border border-solid border-[var(--color-text-on-accent)] bg-[var(--color-accent)] shadow-lg
        hover:bg-[var(--color-text-accent)]"
      :class="{
        'w-[7px] h-[14px]': axis === 'width',
        'w-[14px] h-[7px]': axis === 'height',
        'w-[11px] h-[11px]': axis === 'both',
      }"
    />
  </button>
</template>
