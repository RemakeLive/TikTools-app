<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, shallowRef, useTemplateRef, watch } from 'vue';
import { useRoute } from 'vue-router';
import { useI18n } from 'vue-i18n';
import { useMediaQuery } from '@/shared/lib/media-query.ts';
import BaseButton from '@/shared/ui/button/BaseButton.vue';
import BaseIconButton from '@/shared/ui/button/BaseIconButton.vue';
import IconArrowUpRight from '@/shared/ui/icon/icons/IconArrowUpRight.vue';
import IconChevronRight from '@/shared/ui/icon/icons/IconChevronRight.vue';
import IconClose from '@/shared/ui/icon/icons/IconClose.vue';
import IconColumns from '@/shared/ui/icon/icons/IconColumns.vue';
import IconGrip from '@/shared/ui/icon/icons/IconGrip.vue';
import IconInspect from '@/shared/ui/icon/icons/IconInspect.vue';
import IconRedo from '@/shared/ui/icon/icons/IconRedo.vue';
import IconRefresh from '@/shared/ui/icon/icons/IconRefresh.vue';
import IconRows from '@/shared/ui/icon/icons/IconRows.vue';
import IconSliders from '@/shared/ui/icon/icons/IconSliders.vue';
import IconTree from '@/shared/ui/icon/icons/IconTree.vue';
import IconUndo from '@/shared/ui/icon/icons/IconUndo.vue';
import DesignEditor from './DesignEditor.vue';
import DesignFinder from './DesignFinder.vue';
import DesignResizeHandles from './DesignResizeHandles.vue';
import { designTargets, type DesignTarget } from './selection.ts';
import { useDesignHistory } from './use-design-history.ts';

const { t } = useI18n();
const route = useRoute();
const open = ref(false);
const picking = ref(false);
const browsing = ref(true);
const query = ref('');
const targets = shallowRef<DesignTarget[]>([]);
const index = ref(0);
const target = computed(() => targets.value[index.value]);
const hovered = shallowRef<DesignTarget>();
const highlighted = computed(() => hovered.value ?? (picking.value ? undefined : target.value));
const outline = shallowRef<{ top: number; left: number; width: number; height: number }>();
const handles = useTemplateRef('handles');
const { drafts, count, past, future, edit, beginResize, travel, finish, reset } = useDesignHistory();
const draft = computed(() => target.value && drafts.get(target.value.element));
const left = ref(false);
const narrow = useMediaQuery('(width < 700px)');
const top = ref(false);
const COMPACT_WIDTH = 384;
const WIDE_WIDTH = 540;
const MIN_WIDTH = 296;
const MAX_WIDTH = 720;
const panelWidth = ref(COMPACT_WIDTH);
const resizeFrom = shallowRef<{ pointerId: number; x: number; width: number }>();
let frame = 0;

function clearSelection() {
  handles.value?.cancel();
  picking.value = false;
  browsing.value = true;
  targets.value = [];
  hovered.value = undefined;
  query.value = '';
  reset();
}

function close() {
  open.value = false;
  clearSelection();
}

function togglePicker() {
  hovered.value = undefined;
  picking.value = !picking.value;
}

function choose(item: DesignTarget, path = designTargets(item.element)) {
  if (!item.element.isConnected) return;
  targets.value = path;
  query.value = '';
  index.value = Math.max(0, path.findIndex(entry => entry.uid === item.uid));
  picking.value = false;
  browsing.value = false;
  hovered.value = undefined;
  item.element.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  const rect = item.element.getBoundingClientRect();
  // Dock away from the selected control, keeping the chosen side when both fit.
  if (narrow.value) top.value = rect.top + Math.min(rect.height / 2, 60) > window.innerHeight / 2;
  else if (rect.left >= panelWidth.value + 8 && rect.right > window.innerWidth - panelWidth.value - 8) left.value = true;
  else if (rect.left < panelWidth.value + 8 && rect.right <= window.innerWidth - panelWidth.value - 8) left.value = false;
}

function resetPreview() {
  handles.value?.cancel();
  reset();
}

function history(redo: boolean) {
  handles.value?.cancel();
  const item = travel(redo);
  if (item && (browsing.value || item.element !== target.value?.element || item.uid !== target.value?.uid)) choose(item);
}

function inspectable(node: EventTarget | null): HTMLElement | undefined {
  if (!(node instanceof Element) || node.closest('[data-design-devtools]')) return;
  let element: Element | null = node;
  while (element && !(element instanceof HTMLElement)) element = element.parentElement;
  if (element instanceof HTMLElement && element.closest('#app')) return element;
}

function hover(event: PointerEvent) {
  if (!picking.value) return;
  const element = inspectable(event.target);
  const path = element ? designTargets(element) : [];
  hovered.value = path[1] ?? path[0];
}

function guard(event: Event) {
  if (!picking.value || !inspectable(event.target)) return;
  event.preventDefault();
  event.stopImmediatePropagation();
}

// Disabled controls receive pointer events but do not dispatch a click.
function selectDisabled(event: PointerEvent) {
  if (picking.value && event.target instanceof Element && event.target.closest(':disabled')) select(event);
}

function select(event: MouseEvent) {
  if (!picking.value) return;
  const element = inspectable(event.target);
  if (!element) return;
  guard(event);
  const path = designTargets(element);
  const item = path[1] ?? path[0];
  if (item) choose(item, path);
}

function onKey(event: KeyboardEvent) {
  if (event.key !== 'Escape' || !open.value) return;
  const cancelledDrag = handles.value?.cancel();
  if (!cancelledDrag && !picking.value && !(event.target instanceof Element && event.target.closest('[data-design-devtools]'))) return;
  event.preventDefault();
  event.stopPropagation();
  if (cancelledDrag) return;
  if (picking.value) togglePicker();
  else if (browsing.value && target.value) browsing.value = false;
  else close();
}

function draw() {
  frame = 0;
  if (target.value && !target.value.element.isConnected) {
    targets.value = [];
    browsing.value = true;
  }
  const element = highlighted.value?.element;
  const rect = element?.isConnected ? element.getBoundingClientRect() : undefined;
  const prev = outline.value;
  if (!rect?.width || !rect.height) outline.value = undefined;
  else if (!prev || rect.top !== prev.top || rect.left !== prev.left || rect.width !== prev.width || rect.height !== prev.height) {
    outline.value = { top: rect.top, left: rect.left, width: rect.width, height: rect.height };
  }
  if (highlighted.value || picking.value) frame = requestAnimationFrame(draw);
}

function resize(width: number): void {
  panelWidth.value = Math.round(Math.max(MIN_WIDTH, Math.min(MAX_WIDTH, width)));
}

function startResize(event: PointerEvent): void {
  if (event.button !== 0 || !(event.currentTarget instanceof HTMLElement)) return;
  const pane = event.currentTarget.parentElement;
  if (!pane) return;
  event.currentTarget.setPointerCapture(event.pointerId);
  resizeFrom.value = { pointerId: event.pointerId, x: event.clientX, width: pane.getBoundingClientRect().width };
}

function dragResize(event: PointerEvent): void {
  if (resizeFrom.value?.pointerId === event.pointerId) resize(resizeFrom.value.width + (left.value ? 1 : -1) * (event.clientX - resizeFrom.value.x));
}

function stopResize(event: PointerEvent): void {
  if (resizeFrom.value?.pointerId === event.pointerId) resizeFrom.value = undefined;
}

function resizeKey(event: KeyboardEvent): void {
  const step = (event.shiftKey ? 48 : 16) * (left.value ? -1 : 1);
  if (event.key === 'ArrowLeft') resize(panelWidth.value + step);
  else if (event.key === 'ArrowRight') resize(panelWidth.value - step);
  else if (event.key === 'Home') resize(MIN_WIDTH);
  else if (event.key === 'End') resize(MAX_WIDTH);
  else return;
  event.preventDefault();
}

watch([picking, highlighted], () => {
  if (!frame) frame = requestAnimationFrame(draw);
});
watch(() => route.fullPath, clearSelection);

onMounted(() => {
  document.addEventListener('pointermove', hover, true);
  document.addEventListener('pointerdown', guard, true);
  document.addEventListener('pointerup', selectDisabled, true);
  document.addEventListener('click', select, true);
  document.addEventListener('keydown', onKey, true);
});

onUnmounted(() => {
  document.removeEventListener('pointermove', hover, true);
  document.removeEventListener('pointerdown', guard, true);
  document.removeEventListener('pointerup', selectDisabled, true);
  document.removeEventListener('click', select, true);
  document.removeEventListener('keydown', onKey, true);
  cancelAnimationFrame(frame);
  reset();
});
</script>

<template>
  <span data-design-devtools>
    <BaseButton size="sm" :pressed="open" @click="open ? close() : open = true">
      <template #icon><IconSliders /></template>
      {{ t('designDevtools.title') }}
    </BaseButton>
  </span>
  <Teleport to="body">
    <div
      v-if="outline && highlighted"
      class="design-outline pointer-events-none fixed z-[10010] outline-2 outline-solid [outline-color:var(--color-text-accent)] outline-offset-[-2px]"
      :style="{ top: outline.top + 'px', left: outline.left + 'px', width: outline.width + 'px', height: outline.height + 'px' }"
      data-design-devtools
    >
      <span
        aria-hidden="true"
        class="fixed truncate rounded-[var(--radius-sm)] bg-[var(--color-bg-selected)] px-[var(--space-3)] py-[var(--space-1)]
          text-[color:var(--color-text-on-accent)] shadow-lg"
        :style="{
          top: Math.max(0, outline.top > 24 ? outline.top - 23 : outline.top + 2) + 'px',
          left: 'clamp(0px, ' + outline.left + 'px, 100vw - 240px)',
        }"
      >{{ highlighted.label }} · {{ Math.round(outline.width) }} × {{ Math.round(outline.height) }}</span>
      <DesignResizeHandles
        v-if="target && !browsing && !picking"
        ref="handles"
        :target="target"
        :begin-resize="beginResize"
      />
    </div>
    <section
      v-if="open"
      class="design-pane fixed z-[10011] flex flex-col overflow-hidden [transition-timing-function:var(--ease-out)] [transition-duration:var(--duration-normal)]
        max-w-[calc(100vw_-_2*var(--space-4))]
        rounded-[var(--radius-md)] border border-solid border-[var(--color-border-strong)]
        bg-[var(--color-bg-panel)] text-[color:var(--color-text)] shadow-lg"
      :class="[
        left && !narrow ? 'left-[var(--space-4)]' : 'right-[var(--space-4)]',
        narrow && top ? 'top-[var(--space-4)]' : 'bottom-[calc(var(--control-height-lg)_+_var(--space-4))]',
        narrow ? 'max-h-[56dvh]' : 'max-h-[calc(100dvh_-_2*var(--control-height-lg))]',
        picking ? 'h-[132px]' : 'h-[464px]',
        resizeFrom ? 'transition-none' : '[transition-property:height,width]',
      ]"
      :style="{ width: narrow ? '100%' : panelWidth + 'px' }"
      data-design-devtools
      :aria-label="t('designDevtools.inspector')"
      @focusout="finish"
    >
      <span
        v-if="!narrow"
        class="absolute top-0 bottom-0 z-[1] grid w-[8px] cursor-col-resize touch-none place-items-center hover:bg-[var(--color-bg-hover)]"
        :class="left ? 'right-0' : 'left-0'"
        role="separator"
        tabindex="0"
        aria-orientation="vertical"
        :aria-label="t('designDevtools.resize')"
        :aria-valuemin="MIN_WIDTH"
        :aria-valuemax="MAX_WIDTH"
        :aria-valuenow="panelWidth"
        @pointerdown="startResize"
        @pointermove="dragResize"
        @lostpointercapture="stopResize"
        @keydown="resizeKey"
      ><IconGrip :size="8" /></span>
      <header class="flex shrink-0 items-center gap-[var(--space-2)] bg-[var(--color-bg-panel-header)] px-[var(--space-5)] py-[var(--space-3)]">
        <IconSliders />
        <strong class="mr-auto truncate">{{ t('designDevtools.inspector') }}</strong>
        <BaseIconButton size="sm" :label="t('designDevtools.dock')" @click="narrow ? top = !top : left = !left">
          <IconRows v-if="narrow" />
          <IconColumns v-else />
        </BaseIconButton>
        <BaseIconButton
          v-if="!narrow"
          size="sm"
          :label="t(panelWidth >= WIDE_WIDTH ? 'designDevtools.compact' : 'designDevtools.expand')"
          @click="resize(panelWidth >= WIDE_WIDTH ? COMPACT_WIDTH : WIDE_WIDTH)"
        >
          <IconChevronRight v-if="panelWidth >= WIDE_WIDTH" />
          <IconArrowUpRight v-else />
        </BaseIconButton>
        <BaseIconButton size="sm" :label="t('common.close')" @click="close"><IconClose /></BaseIconButton>
      </header>
      <div v-if="picking" class="flex items-center gap-[var(--space-4)] p-[var(--space-5)]">
        <IconInspect class="shrink-0 text-[color:var(--color-text-accent)]" />
        <span role="status">{{ t('designDevtools.picking') }}</span>
        <BaseButton size="sm" @click="togglePicker">{{ t('common.cancel') }}</BaseButton>
      </div>
      <template v-else>
        <div class="flex shrink-0 items-center gap-[var(--space-3)] px-[var(--space-5)] pt-[var(--space-4)]">
          <BaseButton class="min-w-0 grow" variant="primary" @click="togglePicker">
            <template #icon><IconInspect /></template>
            {{ t('designDevtools.pick') }}
          </BaseButton>
          <BaseButton v-if="target" :pressed="browsing" @click="browsing = !browsing">
            <template #icon><IconTree /></template>
            {{ t('designDevtools.finder') }}
          </BaseButton>
        </div>
        <div class="flex min-h-0 flex-1 flex-col gap-[var(--space-4)] overflow-auto px-[var(--space-5)] py-[var(--space-4)]">
          <DesignFinder v-if="browsing" v-model="query" :selected="target" @choose="choose" @hover="hovered = $event" />
          <template v-else-if="target">
            <div class="grid min-w-0 gap-[var(--space-2)]">
              <select
                v-model="index"
                :aria-label="t('designDevtools.target')"
                class="w-full rounded-[var(--radius-sm)] border border-solid border-[var(--color-border)]
                  bg-[var(--color-bg-field)] p-[var(--space-2)] text-inherit [font:inherit]"
              >
                <option v-for="(item, position) in targets" :key="position" :value="position">
                  {{ item.file ? item.label : '&lt;' + item.label + '&gt;' }}
                </option>
              </select>
              <code v-if="target.file" class="design-path truncate text-[length:var(--font-size-xs)] text-[color:var(--color-text-muted)]" :title="target.file">
                {{ target.file }}
              </code>
            </div>
            <DesignEditor :target="target" :draft="draft" @edit="(key, value) => target && edit(target, key, value)" />
          </template>
        </div>
        <footer class="flex shrink-0 items-center gap-[var(--space-2)] bg-[var(--color-bg-panel-header)] px-[var(--space-5)] py-[var(--space-3)]">
          <BaseIconButton size="sm" :label="t('designDevtools.undo')" :disabled="!past.length" @click="history(false)"><IconUndo /></BaseIconButton>
          <BaseIconButton size="sm" :label="t('designDevtools.redo')" :disabled="!future.length" @click="history(true)"><IconRedo /></BaseIconButton>
          <span class="mr-auto truncate text-[color:var(--color-text-muted)]">{{ t('designDevtools.temporary') }} · {{ count }}</span>
          <BaseButton size="sm" :disabled="!count" @click="resetPreview">
            <template #icon><IconRefresh /></template>
            {{ t('designDevtools.reset') }}
          </BaseButton>
        </footer>
      </template>
    </section>
  </Teleport>
</template>
