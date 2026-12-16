<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, shallowRef, watch, type CSSProperties } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';
import BaseButton from '@/shared/ui/button/BaseButton.vue';
import BaseIconButton from '@/shared/ui/button/BaseIconButton.vue';
import IconArrowUpRight from '@/shared/ui/icon/icons/IconArrowUpRight.vue';
import IconChevronRight from '@/shared/ui/icon/icons/IconChevronRight.vue';
import IconClose from '@/shared/ui/icon/icons/IconClose.vue';
import IconCopy from '@/shared/ui/icon/icons/IconCopy.vue';
import IconGrip from '@/shared/ui/icon/icons/IconGrip.vue';
import IconRefresh from '@/shared/ui/icon/icons/IconRefresh.vue';
import IconSearch from '@/shared/ui/icon/icons/IconSearch.vue';
import IconSliders from '@/shared/ui/icon/icons/IconSliders.vue';
import DesignValueEditor from './DesignValueEditor.vue';
import { designProperties, propertyGroups, type DesignProperty } from './design-properties.ts';
import { createStylePreview, designTargets, type DesignTarget } from './selection.ts';

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const open = ref(false);
const picking = ref(false);
const targets = shallowRef<DesignTarget[]>([]);
const index = ref(0);
const hovered = shallowRef<HTMLElement>();
const target = computed(() => targets.value[index.value]);
const outline = shallowRef<CSSProperties>();
const property = ref<DesignProperty>('width');
const groupedProperties = propertyGroups.map(group => ({
  group,
  properties: Object.entries(designProperties).filter(([, definition]) => definition.group === group),
}));
const COMPACT_WIDTH = 360;
const WIDE_WIDTH = 520;
const MIN_WIDTH = 272;
const MAX_WIDTH = 720;
const panelWidth = ref(COMPACT_WIDTH);
let resizeFrom: { pointerId: number; x: number; width: number } | undefined;
const value = ref('');
const measured = ref('');
const copyStatus = ref<'copied' | 'copyFailed'>();
const declarations = ref(new Map<string, string>());
let preview: ReturnType<typeof createStylePreview>;
let outlineKey = '';
const css = computed(() => [...declarations.value].map(([name, draft]) => `${name}: ${draft};`).join('\n'));
const validValue = computed(() => value.value.trim() !== '' && CSS.supports(property.value, value.value.trim()));
let frame = 0;

function reset(): void {
  preview?.dispose();
  preview = undefined;
  declarations.value.clear();
  value.value = '';
  copyStatus.value = undefined;
}

function clear(): void {
  open.value = false;
  reset();
  picking.value = false;
  targets.value = [];
  hovered.value = undefined;
}

function toggle(): void {
  if (open.value) clear();
  else open.value = true;
}

async function openConnections(): Promise<void> {
  await router.push({ name: 'connections' });
  clear();
}

function pick(): void {
  reset();
  targets.value = [];
  picking.value = true;
}

function inspectable(node: EventTarget | null): HTMLElement | undefined {
  if (!(node instanceof Element) || node.closest('[data-design-devtools]')) return;
  let element: Element | null = node;
  while (element && !(element instanceof HTMLElement)) element = element.parentElement;
  if (element instanceof HTMLElement && element.closest('#app')) return element;
}

function hover(event: PointerEvent): void {
  if (picking.value) hovered.value = inspectable(event.target);
}

function select(event: MouseEvent): void {
  if (!picking.value) return;
  const element = inspectable(event.target);
  if (!element) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  targets.value = designTargets(element);
  index.value = targets.value.length > 1 ? 1 : 0;
  picking.value = false;
  hovered.value = undefined;
}

function onKey(event: KeyboardEvent): void {
  if (event.key === 'Escape' && open.value) {
    event.preventDefault();
    event.stopPropagation();
    clear();
  }
}

function draw(): void {
  const selected = target.value?.element;
  if (selected && !selected.isConnected) clear();
  const element = picking.value ? hovered.value : selected;
  const rect = element?.isConnected ? element.getBoundingClientRect() : undefined;
  const key = rect ? [rect.top, rect.left, rect.width, rect.height].join(',') : '';
  if (outlineKey !== key) {
    outlineKey = key;
    outline.value = rect?.width && rect.height ? {
      top: `${rect.top}px`, left: `${rect.left}px`, width: `${rect.width}px`, height: `${rect.height}px`,
    } : undefined;
  }
  if (picking.value || target.value) frame = requestAnimationFrame(draw);
  else frame = 0;
}

function measure(): void {
  measured.value = target.value ? getComputedStyle(target.value.element).getPropertyValue(property.value) : '';
}

function apply(): void {
  const element = target.value?.element;
  if (!element || !validValue.value) return;
  preview ??= createStylePreview(element);
  if (!preview) return;
  preview.style.setProperty(property.value, value.value.trim(), 'important');
  declarations.value.set(property.value, value.value.trim());
  copyStatus.value = undefined;
  measure();
}

function restore(): void {
  reset();
  measure();
  value.value = measured.value;
}

function resize(width: number): void {
  panelWidth.value = Math.round(Math.max(MIN_WIDTH, Math.min(MAX_WIDTH, width)));
}

function startResize(event: PointerEvent): void {
  if (event.button !== 0 || !(event.currentTarget instanceof HTMLElement)) return;
  const pane = event.currentTarget.parentElement;
  if (!pane) return;
  event.currentTarget.setPointerCapture(event.pointerId);
  resizeFrom = { pointerId: event.pointerId, x: event.clientX, width: pane.getBoundingClientRect().width };
}

function dragResize(event: PointerEvent): void {
  if (resizeFrom?.pointerId === event.pointerId) resize(resizeFrom.width + resizeFrom.x - event.clientX);
}

function stopResize(event: PointerEvent): void {
  if (resizeFrom?.pointerId === event.pointerId) resizeFrom = undefined;
}

function resizeKey(event: KeyboardEvent): void {
  const step = event.shiftKey ? 48 : 16;
  if (event.key === 'ArrowLeft') resize(panelWidth.value + step);
  else if (event.key === 'ArrowRight') resize(panelWidth.value - step);
  else if (event.key === 'Home') resize(MIN_WIDTH);
  else if (event.key === 'End') resize(MAX_WIDTH);
  else return;
  event.preventDefault();
}

async function copy(): Promise<void> {
  try {
    await navigator.clipboard.writeText(css.value);
    copyStatus.value = 'copied';
  } catch {
    copyStatus.value = 'copyFailed';
  }
}

watch([picking, target], () => {
  if (!frame) frame = requestAnimationFrame(draw);
});
watch([target, property], ([next], [previous]) => {
  if (next !== previous) reset();
  measure();
  value.value = declarations.value.get(property.value) ?? measured.value.trim();
});

onMounted(() => {
  document.addEventListener('pointermove', hover, true);
  document.addEventListener('click', select, true);
  document.addEventListener('keydown', onKey, true);
});

onUnmounted(() => {
  document.removeEventListener('pointermove', hover, true);
  document.removeEventListener('click', select, true);
  document.removeEventListener('keydown', onKey, true);
  cancelAnimationFrame(frame);
  reset();
});
</script>

<template>
  <span data-design-devtools>
    <BaseButton size="sm" :pressed="open" @click="toggle">
      <template #icon><IconSliders /></template>
      {{ t('designDevtools.title') }}
    </BaseButton>
  </span>
  <Teleport to="body">
    <div
      v-if="outline"
      class="design-outline pointer-events-none fixed z-[10010] outline-2 outline-solid [outline-color:var(--color-text-accent)] outline-offset-[-2px]"
      :style="outline"
      aria-hidden="true"
    />
    <section
      v-if="open"
      class="design-pane fixed right-[var(--space-4)] bottom-[calc(var(--control-height-lg)_+_var(--space-4))] z-[10011]
        grid max-h-[calc(100dvh_-_2*var(--control-height-lg))] max-w-[calc(100vw_-_2*var(--space-4))]
        gap-[var(--space-3)] overflow-auto rounded-[var(--radius-md)] border border-solid border-[var(--color-border-strong)]
        bg-[var(--color-bg-panel)] p-[var(--space-4)] text-[color:var(--color-text)] shadow-lg"
      :style="{ width: `${panelWidth}px` }"
      data-design-devtools
      :aria-label="t('designDevtools.inspector')"
    >
      <span
        class="absolute top-0 bottom-0 left-0 grid w-[8px] cursor-col-resize touch-none place-items-center hover:bg-[var(--color-bg-hover)]"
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
      <header class="flex min-w-0 items-center justify-between gap-[var(--space-2)]">
        <strong>{{ t('designDevtools.inspector') }}</strong>
        <div class="flex items-center gap-[var(--space-2)]">
          <BaseIconButton
            size="sm"
            :label="t(panelWidth >= WIDE_WIDTH ? 'designDevtools.compact' : 'designDevtools.expand')"
            @click="resize(panelWidth >= WIDE_WIDTH ? COMPACT_WIDTH : WIDE_WIDTH)"
          >
            <IconChevronRight v-if="panelWidth >= WIDE_WIDTH" />
            <IconArrowUpRight v-else />
          </BaseIconButton>
          <BaseIconButton size="sm" :label="t('common.close')" @click="clear"><IconClose /></BaseIconButton>
        </div>
      </header>
      <p v-if="picking" role="status">{{ t('designDevtools.picking') }}</p>
      <template v-else-if="target">
        <label class="grid min-w-0 gap-[var(--space-2)]">
          {{ t('designDevtools.target') }}
          <select
            v-model="index"
            class="w-full rounded-[var(--radius-sm)] border border-solid border-[var(--color-border)]
              bg-[var(--color-bg-field)] p-[var(--space-2)] text-inherit [font:inherit]"
          >
            <option v-for="(item, position) in targets" :key="position" :value="position">{{ item.label }}</option>
          </select>
        </label>
        <code v-if="target.file" class="design-path m-0 text-[color:var(--color-text-muted)] [overflow-wrap:anywhere]">{{ target.file }}</code>
        <form class="grid min-w-0 gap-[var(--space-3)]" @submit.prevent="apply">
          <label class="grid min-w-0 gap-[var(--space-2)]">
            {{ t('designDevtools.property') }}
            <select
              v-model="property"
              class="w-full rounded-[var(--radius-sm)] border border-solid border-[var(--color-border)]
                bg-[var(--color-bg-field)] p-[var(--space-2)] text-inherit [font:inherit]"
            >
              <optgroup v-for="group in groupedProperties" :key="group.group" :label="t(`designDevtools.groups.${group.group}`)">
                <option v-for="[name] in group.properties" :key="name" :value="name">{{ t(`designDevtools.properties.${name}`) }}</option>
              </optgroup>
            </select>
          </label>
          <DesignValueEditor :key="`${index}:${property}`" v-model="value" :editor="designProperties[property]" :measured="measured" />
          <div class="flex items-center justify-between gap-[var(--space-2)]">
            <BaseButton type="submit" size="sm" variant="primary" :disabled="!validValue">{{ t('designDevtools.apply') }}</BaseButton>
            <BaseButton size="sm" :disabled="!css" @click="restore">
              <template #icon><IconRefresh /></template>
              {{ t('designDevtools.reset') }}
            </BaseButton>
          </div>
        </form>
        <template v-if="css">
          <label class="grid min-w-0 gap-[var(--space-2)]">
            {{ t('designDevtools.previewCss') }}
            <textarea
              :value="css"
              class="w-full rounded-[var(--radius-sm)] border border-solid border-[var(--color-border)]
                bg-[var(--color-bg-field)] p-[var(--space-2)] text-inherit [font:inherit]"
              readonly
              rows="3"
            />
          </label>
          <div class="flex items-center justify-between gap-[var(--space-2)]">
            <BaseButton size="sm" @click="copy">
              <template #icon><IconCopy /></template>
              {{ t('designDevtools.copy') }}
            </BaseButton>
            <span v-if="copyStatus" role="status">{{ t(`designDevtools.${copyStatus}`) }}</span>
          </div>
        </template>
        <BaseButton size="sm" variant="ghost" @click="pick">
          <template #icon><IconSearch /></template>
          {{ t('designDevtools.pickAnother') }}
        </BaseButton>
      </template>
      <div v-else class="grid gap-[var(--space-3)]">
        <BaseButton size="sm" variant="primary" @click="pick">
          <template #icon><IconSearch /></template>
          {{ t('designDevtools.pick') }}
        </BaseButton>
        <BaseButton v-if="route.name !== 'connections'" size="sm" @click="openConnections">{{ t('designDevtools.openConnections') }}</BaseButton>
      </div>
    </section>
  </Teleport>
</template>
