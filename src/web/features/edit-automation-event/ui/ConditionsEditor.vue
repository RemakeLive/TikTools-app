<script setup lang="ts">
import { MAX_EVENT_FILTERS } from '@automation/behavior/schema.ts';
import { ConditionBuilder, type ConditionRule } from '@remakelive/ui/advanced';
import { computed, onBeforeUnmount, ref, toRaw, toRef, useId, watch } from 'vue';
import type { ConditionMatchMode, EventFilter } from '@automation/behavior/types.ts';
import { normalizeCapturedKey } from '@/entities/automation/lib/key-capture.ts';
import {
  captureAlias,
  needsValue,
} from '@/entities/automation/lib/conditions.ts';
import { useAutomationText } from '@/entities/automation/model/use-automation-text.ts';
import { editedFilter, toSimple, useConditionRows } from '../model/use-condition-rows.ts';
import BaseIconButton from '@/shared/ui/button/BaseIconButton.vue';
import BaseComboBox from '@/shared/ui/combo-box/BaseComboBox.vue';
import IconCheck from '@/shared/ui/icon/icons/IconCheck.vue';
import IconCopy from '@/shared/ui/icon/icons/IconCopy.vue';
import IconFlow from '@/shared/ui/icon/icons/IconFlow.vue';
import IconMoreVertical from '@/shared/ui/icon/icons/IconMoreVertical.vue';
import IconPlus from '@/shared/ui/icon/icons/IconPlus.vue';
import IconRecord from '@/shared/ui/icon/icons/IconRecord.vue';
import IconTrash from '@/shared/ui/icon/icons/IconTrash.vue';
import { useCopyFeedback } from '@/shared/ui/json/use-json-copy.ts';
import BaseContextMenu from '@/shared/ui/menu/BaseContextMenu.vue';
import type { MenuAction, MenuEntry } from '@/shared/ui/menu/menu-types.ts';
import BaseSearchSelect from '@/shared/ui/search-select/BaseSearchSelect.vue';
import type { SearchOption } from '@/shared/ui/search-select/search-option.ts';
import BaseTextField from '@/shared/ui/text-field/BaseTextField.vue';

const props = withDefaults(defineProps<{
  trigger: string;
  samples?: readonly unknown[];
  gifts: readonly SearchOption[];
  viewers: readonly SearchOption[];
  filters: EventFilter[];
  group?: boolean;
  limit?: number;
  matchMode?: ConditionMatchMode;
}>(), { group: false, limit: MAX_EVENT_FILTERS, matchMode: 'and' });

const emit = defineEmits<{
  change: [patch: { filters: EventFilter[]; matchMode: ConditionMatchMode }];
}>();

const { t } = useAutomationText();
const { choices, conditions, rows, rules, captureToken, conditionLabel, initialFilter } = useConditionRows(
  () => props.trigger, () => props.samples ?? [], toRef(props, 'filters'),
);
const id = useId();
const recording = ref<number | null>(null);
/** The footer icon toggles the optional capture view; values stay the default. */
const capturesVisible = ref(false);
const { copiedKey: copiedRow, copyKeyed } = useCopyFeedback<number>();

async function copyCapture(index: number): Promise<void> {
  await copyKeyed(index, captureToken(index));
}

const modeOptions = computed(() => [
  { value: 'and', label: t('automations.conditions.matchAll') },
  { value: 'or', label: t('automations.conditions.matchAny') },
]);
/** One action list for the kebab, right-click and touch long-press. */
const rowMenu = computed<MenuEntry[]>(() => [
  { id: 'duplicate', label: t('automations.conditions.duplicate'), icon: IconCopy, disabled: rows.value.length >= props.limit },
  { id: 'remove', label: t('automations.conditions.remove'), icon: IconTrash },
]);

// Projection and normalization both allocate new objects. Carry the runtime key
// across edits, but give copies and replacement records their own identities.
const filterIds = new WeakMap<EventFilter, number>();
let nextId = 0;
function filterId(filter: EventFilter): number {
  const raw = toRaw(filter);
  const existing = filterIds.get(raw);
  if (existing !== undefined) return existing;
  filterIds.set(raw, ++nextId);
  return nextId;
}

const rowIds = computed(() => conditions.value.map(filterId));

function rowKey(_rule: ConditionRule, index: number): number {
  return rowIds.value[index] ?? -1;
}

function normalizeRow(filter: EventFilter): EventFilter {
  const normalized = toSimple(filter);
  filterIds.set(normalized, filterId(filter));
  return normalized;
}

// Preserve untouched lists, quantifiers and aliases when another row changes.
function write(next: readonly EventFilter[], matchMode = props.matchMode): void {
  if (next.length > props.limit) return;
  const filters = next.map(filter => conditions.value.includes(filter) ? filter : normalizeRow(filter));
  emit('change', { filters, matchMode });
}

function replace(index: number, next: EventFilter): void {
  const current = conditions.value[index];
  if (!current) return;
  filterIds.set(toRaw(next), filterId(current));
  write(conditions.value.map((filter, position) => (position === index ? next : filter)));
}

function updateRules(next: ConditionRule[]): void {
  const index = next.findIndex((rule, position) => rule !== rules.value[position]);
  const filter = conditions.value[index];
  const rule = next[index];
  const previous = rules.value[index];
  if (filter && rule && previous) replace(index, editedFilter(props.trigger, filter, rule, previous));
}

function setValue(index: number, value: string): void {
  const filter = conditions.value[index];
  if (filter !== undefined) replace(index, { ...filter, value });
}

function setAlias(index: number, alias: string): void {
  const filter = conditions.value[index];
  if (filter !== undefined) replace(index, { ...filter, as: captureAlias(alias) });
}

function setPath(index: number, path: string): void {
  const filter = conditions.value[index];
  if (filter !== undefined) replace(index, { ...filter, path });
}

function setMode(value: string | undefined): void {
  if (value !== 'and' && value !== 'or') return;
  write(conditions.value, value);
}

function add(): void {
  write([...conditions.value, initialFilter()]);
}

function remove(index: number): void {
  write(conditions.value.filter((_, position) => position !== index));
}

function duplicate(index: number): void {
  const source = conditions.value[index];
  if (source === undefined) return;
  const copy: EventFilter = { ...toSimple(source), ...(source.values ? { values: [...source.values] } : {}) };
  const list = conditions.value;
  write([...list.slice(0, index + 1), copy, ...list.slice(index + 1)]);
}

/** The kebab feeds the same menu as right-click (desktop) and long-press (mobile). */
function openRowMenu(event: MouseEvent): void {
  const button = event.currentTarget;
  if (!(button instanceof HTMLElement)) return;
  const rect = button.getBoundingClientRect();
  button.dispatchEvent(
    new MouseEvent('contextmenu', {
      bubbles: true,
      cancelable: true,
      clientX: rect.right,
      clientY: rect.bottom,
    }),
  );
}

const menuRow = ref<number>();
function selectRow(event: MouseEvent | KeyboardEvent): void {
  const row = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-condition-index]') : null;
  menuRow.value = row ? rowIds.value[Number(row.dataset.conditionIndex)] : undefined;
}

function onRowAction(action: MenuAction): void {
  if (menuRow.value === undefined) return;
  const index = rowIds.value.indexOf(menuRow.value);
  if (index < 0) return;
  if (action.id === 'duplicate') duplicate(index);
  else if (action.id === 'remove') remove(index);
}

function onRecordKey(event: KeyboardEvent): void {
  if (recording.value === null) return;
  const index = rowIds.value.indexOf(recording.value);
  if (index < 0) return stopRecording();
  event.preventDefault();
  event.stopPropagation();
  if (event.key === 'Escape') {
    stopRecording();
    return;
  }
  const captured = normalizeCapturedKey(event);
  if (!captured) return;
  const filter = conditions.value[index];
  if (filter) setValue(index, /\.modifiers$/.test(filter.path) ? captured.modifiers : captured.key);
  stopRecording();
}

function startRecording(index: number): void {
  stopRecording();
  const target = rowIds.value[index];
  if (target === undefined) return;
  recording.value = target;
  window.addEventListener('keydown', onRecordKey, true);
}

function isRecording(index: number): boolean {
  return recording.value === rowIds.value[index];
}

function stopRecording(): void {
  recording.value = null;
  window.removeEventListener('keydown', onRecordKey, true);
}

watch(rowIds, ids => {
  if (recording.value !== null && !ids.includes(recording.value)) stopRecording();
});
onBeforeUnmount(stopRecording);
</script>

<template>
  <BaseContextMenu
    v-if="!capturesVisible"
    :items="rowMenu"
    :disabled="!rows.length"
    @open="selectRow"
    @select="onRowAction"
  >
    <ConditionBuilder
      :model-value="rules"
      :fields="choices"
      searchable-fields
      :get-row-key="rowKey"
      :show-add="false"
      :show-match-mode="false"
      @update:model-value="updateRules"
    >
      <template #value="{ index, id: controlId, error, describedBy, update }">
        <BaseSearchSelect
          v-if="rows[index]?.kind === 'gift' || rows[index]?.kind === 'user'"
          :id="controlId"
          :model-value="rows[index]?.filter.value ?? ''"
          :options="rows[index]?.kind === 'gift' ? gifts : viewers"
          :placeholder="rows[index]?.kind === 'gift' ? t('automations.pickers.giftSearch') : t('automations.pickers.viewerSearch')"
          allow-custom
          :invalid="Boolean(error)"
          :aria-describedby="describedBy"
          @update:model-value="update"
        />
        <span
          v-else
          class="conditions__option"
        >
          <BaseComboBox
            :id="controlId"
            :model-value="rows[index]?.filter.value"
            :options="rows[index]?.options ?? []"
            size="sm"
            :aria-describedby="describedBy"
            :aria-invalid="Boolean(error) || undefined"
            @update:model-value="update(String($event ?? ''))"
          />
          <BaseIconButton
            :label="isRecording(index) ? t('automations.conditions.recording') : t('automations.conditions.record')"
            size="sm"
            :pressed="isRecording(index)"
            @click="isRecording(index) ? stopRecording() : startRecording(index)"
          >
            <IconRecord />
          </BaseIconButton>
        </span>
      </template>
      <template #actions>
        <BaseIconButton
          :label="t('automations.conditions.actions')"
          size="sm"
          aria-haspopup="menu"
          @click="openRowMenu"
        >
          <IconMoreVertical />
        </BaseIconButton>
      </template>
      <template #detail="{ index }">
        <BaseTextField
          v-if="!rows[index]?.known"
          :id="`${id}-path-${index}`"
          class="conditions__path"
          :model-value="rows[index]?.filter.path"
          :invalid="rows[index]?.unavailable"
          size="sm"
          :placeholder="t('automations.conditions.customPlaceholder')"
          :aria-label="t('automations.conditions.customPath')"
          spellcheck="false"
          @update:model-value="setPath(index, $event)"
        />
      </template>
    </ConditionBuilder>
  </BaseContextMenu>
  <div
    v-else
    class="conditions__captures"
  >
    <div
      v-for="row in rows.filter((entry) => needsValue(entry.filter.operator))"
      :key="row.index"
      class="conditions__capture"
    >
      <span
        class="conditions__capturekey"
        :title="t('automations.conditions.capturesHint', { token: captureToken(row.index) })"
      >{{ conditionLabel(row.index) }}</span>
      <BaseTextField
        :model-value="row.filter.as ?? ''"
        size="sm"
        :placeholder="t('automations.conditions.aliasPlaceholder')"
        :aria-label="t('automations.conditions.alias')"
        spellcheck="false"
        @update:model-value="setAlias(row.index, $event)"
      />
      <BaseIconButton
        :label="copiedRow === row.index ? t('common.copied') : t('common.copy')"
        size="sm"
        @click="copyCapture(row.index)"
      >
        <IconCheck v-if="copiedRow === row.index" />
        <IconCopy v-else />
      </BaseIconButton>
    </div>
  </div>
  <div class="conditions__foot">
    <BaseIconButton
      class="conditions__add"
      :disabled="rows.length >= limit"
      :label="t('automations.conditions.add')"
      variant="default"
      size="sm"
      @click="add"
    >
      <IconPlus />
    </BaseIconButton>
    <BaseIconButton
      :label="t('automations.conditions.captures')"
      size="sm"
      :pressed="capturesVisible"
      @click="capturesVisible = !capturesVisible"
    >
      <IconFlow />
    </BaseIconButton>
    <div
      v-if="!group && rows.length > 1"
      class="conditions__mode"
    >
      <span class="conditions__modelabel">{{ t('automations.conditions.matchMode') }}</span>
      <BaseComboBox
        :model-value="matchMode"
        :options="modeOptions"
        size="sm"
        :aria-label="t('automations.conditions.matchMode')"
        @update:model-value="setMode"
      />
    </div>
  </div>
</template>
