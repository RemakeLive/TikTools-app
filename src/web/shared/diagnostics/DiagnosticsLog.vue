<script setup lang="ts">
import BaseCheckbox from '@/shared/ui/checkbox/BaseCheckbox.vue';
import { appStorage } from '@/shared/lib/app-storage.ts';
import BaseEmptyState from '@/shared/ui/empty-state/BaseEmptyState.vue';
import BaseAlert from '@/shared/ui/alert/BaseAlert.vue';
import { Badge } from '@remakelive/ui';
import { computed, inject, ref, watch, useId } from 'vue';
import { LogViewer } from '@remakelive/ui/advanced';
import { useI18n } from 'vue-i18n';
import { diagnosticLog, diagnosticView, formatDiagnostics, type DiagnosticEntry, type DiagnosticLevel } from './log.ts';
import BaseButton from '@/shared/ui/button/BaseButton.vue';
import BaseTextField from '@/shared/ui/text-field/BaseTextField.vue';
import BaseComboBox from '@/shared/ui/combo-box/BaseComboBox.vue';
import BaseIconButton from '@/shared/ui/button/BaseIconButton.vue';
import IconFilter from '@/shared/ui/icon/icons/IconFilter.vue';
import IconCopy from '@/shared/ui/icon/icons/IconCopy.vue';
import IconTrash from '@/shared/ui/icon/icons/IconTrash.vue';
import IconClose from '@/shared/ui/icon/icons/IconClose.vue';
import BaseJsonView from '@/shared/ui/json/BaseJsonView.vue';
import IconDownload from '@/shared/ui/icon/icons/IconDownload.vue';
import { controlClientKey } from '@/shared/api/use-control-client.ts';
import { downloadTextFile } from '@/shared/lib/download-file.ts';
const client = inject(controlClientKey, null);
const { t } = useI18n();
const { entries, dropped } = diagnosticLog;
const { source, entityId, selectedId, request } = diagnosticView;
const level = ref<DiagnosticLevel | ''>('');
const search = ref('');
const notice = ref('');
const fallback = ref('');
const filtersOpen = ref(false);
const rawId = ref('');
const filtersButton = ref<InstanceType<typeof BaseButton> | null>(null);
const filterId = useId();
const repeated = ref(false);
const withDetails = ref(false);
const displayKeys = ['showTime', 'showSource', 'wrapMessages'] as const;
const display = ref({ showTime: true, showSource: true, wrapMessages: false });
const storageKey = 'tiktools.diagnostics.display';
try {
  const saved = JSON.parse(appStorage().getItem(storageKey) ?? 'null');
  for (const key of displayKeys) {
    if (typeof saved?.[key] === 'boolean') display.value[key] = saved[key];
  }
} catch {
  // Storage may be unavailable in a restricted webview.
}
watch(display, (preferences) => {
  try {
    appStorage().setItem(storageKey, JSON.stringify(preferences));
  } catch {
    // Keep the current view usable without persistence.
  }
}, { deep: true });

const filterCount = computed(() => [repeated.value, withDetails.value, source.value, entityId.value, level.value, search.value.trim()].filter(Boolean).length);
const hasFilters = computed(() => filterCount.value > 0);
const contextualEntries = computed(() => entries.value.filter(entry =>
  (!entityId.value || entry.entityId === entityId.value)
  && (!repeated.value || entry.repeatCount > 1)
  && (!withDetails.value || entry.details || entry.fields.length || entry.requestId),
));
const sources = ['live', 'monitor', 'discovery', 'plugins', 'account', 'sync', 'updates', 'transport', 'catalog', 'install', 'relay', 'integrations'] as const;
const sourceOptions = computed(() => [{ value: '', label: t('diagnostics.allSources') }, ...sources.map(value => ({ value, label: t(`diagnostics.sources.${value}`) }))]);
const levelOptions = computed(() => [
  { value: '' as const, label: t('diagnostics.allLevels') },
  ...(['info', 'warning', 'error'] as const).map(value => ({ value, label: t(`diagnostics.${value}`) })),
]);
const levels = ['error', 'warning', 'info'] as const;

function closeFilters(): void {
  filtersOpen.value = false;
  filtersButton.value?.$el?.focus();
}
function setSource(value: string | undefined): void {
  source.value = value ?? '';
  entityId.value = '';
  selectedId.value = '';
}
function reset(): void {
  setSource('');
  level.value = '';
  search.value = '';
  repeated.value = false;
  withDetails.value = false;
}

// Clipboard and IPC promises may settle after a filter change or account switch.
// Never reinsert a previous session's export into the manual-copy field.
let exportRevision = 0;
function resetExport(): void {
  exportRevision++;
  notice.value = '';
  fallback.value = '';
}
async function copy(text: string): Promise<void> {
  resetExport();
  const revision = exportRevision;
  try {
    await navigator.clipboard.writeText(text);
    if (revision === exportRevision) notice.value = t('diagnostics.copied');
  } catch {
    if (revision !== exportRevision) return;
    fallback.value = text;
    notice.value = t('diagnostics.copyFailed');
  }
}
async function exportText(filtered: readonly DiagnosticEntry[]): Promise<void> {
  resetExport();
  const revision = exportRevision;
  const content = formatDiagnostics(filtered);
  try {
    if (window.ipc && client) await client.call('system.saveFile', { filename: 'remakelive-studio-diagnostics.txt', content });
    else downloadTextFile('remakelive-studio-diagnostics.txt', content, 'text/plain;charset=utf-8');
    if (revision === exportRevision) notice.value = t('diagnostics.exported');
  } catch {
    if (revision !== exportRevision) return;
    notice.value = t('diagnostics.exportFailed');
    fallback.value = content;
  }
}

watch(request, () => {
  search.value = '';
  repeated.value = false;
  withDetails.value = false;
  level.value = '';
});
watch(entries, () => diagnosticLog.markRead());
watch(entries, current => {
  // A live log keeps receiving events while someone manually copies a snapshot.
  if (!current.length) resetExport();
}, { flush: 'sync' });
watch([source, entityId, level, search, repeated, withDetails, request], resetExport, { flush: 'sync' });
watch(selectedId, () => { rawId.value = ''; });
function selectFallback(event: FocusEvent): void {
  if (event.target instanceof HTMLTextAreaElement) event.target.select();
}
</script>

<template>
  <LogViewer
    :key="request"
    class="logs"
    :class="{
      'logs--hide-time': !display.showTime,
      'logs--hide-source': !display.showSource,
      'logs--wrap': display.wrapMessages,
    }"
    :label="t('diagnostics.title')"
    :entries="contextualEntries"
    :selected-id="selectedId || null"
    :search="search"
    :source="source"
    :level="level"
    :copyable="false"
    :downloadable="false"
    max-height="none"
    @update:selected-id="selectedId = String($event ?? '')"
  >
    <template #controls="{ filtered, levels: counts, selectionStatus }">
      <div class="logs__toolbar">
        <BaseTextField
          v-model="search"
          class="logs__search"
          type="search"
          :placeholder="t('diagnostics.searchShort')"
          :aria-label="t('diagnostics.search')"
        />
        <BaseButton
          ref="filtersButton"
          class="logs__filter-button"
          data-guide="diagnostics-filters"
          :aria-expanded="filtersOpen"
          :aria-controls="filterId"
          @click="filtersOpen = !filtersOpen"
        >
          <template #icon>
            <IconFilter />
          </template>
          {{ t('diagnostics.filters') }}<Badge
            v-if="filterCount"
            class="logs__count"
          >{{ filterCount }}</Badge>
        </BaseButton>
        <div
          class="logs__tools"
          data-guide="diagnostics-actions"
          role="group"
          :aria-label="t('diagnostics.actions')"
        >
          <BaseIconButton
            :label="t(hasFilters ? 'diagnostics.copyFiltered' : 'diagnostics.copyAll')"
            :disabled="!filtered.length"
            @click="copy(formatDiagnostics(filtered))"
          >
            <IconCopy />
          </BaseIconButton>
          <BaseIconButton
            :label="t('diagnostics.export')"
            :disabled="!filtered.length"
            @click="exportText(filtered)"
          >
            <IconDownload />
          </BaseIconButton>
          <BaseIconButton
            :label="t('diagnostics.clear')"
            :disabled="!entries.length"
            @click="diagnosticLog.clear(); notice = t('diagnostics.cleared')"
          >
            <IconTrash />
          </BaseIconButton>
        </div>
      </div>
      <div
        v-show="filtersOpen"
        :id="filterId"
        class="logs__filters"
        role="group"
        :aria-label="t('diagnostics.filters')"
        @keydown.esc.stop.prevent="closeFilters"
      >
        <label class="logs__filter"><span>{{ t('diagnostics.sourceLabel') }}</span><BaseComboBox
          :model-value="source"
          :options="sourceOptions"
          :aria-label="t('diagnostics.allSources')"
          @update:model-value="setSource"
        /></label>
        <label class="logs__filter"><span>{{ t('diagnostics.levelLabel') }}</span><BaseComboBox
          :model-value="level"
          :options="levelOptions"
          :aria-label="t('diagnostics.allLevels')"
          @update:model-value="level = $event ?? ''"
        /></label>
        <BaseCheckbox v-model="repeated" data-test="logs-repeated">
          {{ t('diagnostics.repeatedOnly') }}
        </BaseCheckbox>
        <BaseCheckbox v-model="withDetails" data-test="logs-details">
          {{ t('diagnostics.withDetails') }}
        </BaseCheckbox>
        <fieldset class="logs__display">
          <legend>{{ t('diagnostics.display') }}</legend>
          <BaseCheckbox
            v-for="key in displayKeys"
            :key="key"
            v-model="display[key]"
            :data-test="'logs-' + key"
          >
            {{ t('diagnostics.' + key) }}
          </BaseCheckbox>
        </fieldset>
        <div class="logs__filter-actions">
          <BaseButton
            variant="ghost"
            :disabled="!hasFilters"
            @click="reset"
          >
            {{ t('diagnostics.resetFilters') }}
          </BaseButton>
          <BaseButton
            v-if="hasFilters"
            :disabled="!entries.length"
            @click="copy(formatDiagnostics(entries))"
          >
            <template #icon>
              <IconCopy />
            </template>{{ t('diagnostics.copyAll') }}
          </BaseButton>
        </div>
      </div>
      <div
        v-if="source || level || entityId || repeated || withDetails"
        class="logs__chips"
        :aria-label="t('diagnostics.activeFilters')"
      >
        <BaseButton
          v-if="repeated"
          size="sm"
          class="logs__chip"
          :aria-label="t('diagnostics.removeFilter', { value: t('diagnostics.repeatedOnly') })"
          @click="repeated = false"
        >
          {{ t('diagnostics.repeatedOnly') }}<IconClose aria-hidden="true" />
        </BaseButton>
        <BaseButton
          v-if="withDetails"
          size="sm"
          class="logs__chip"
          :aria-label="t('diagnostics.removeFilter', { value: t('diagnostics.withDetails') })"
          @click="withDetails = false"
        >
          {{ t('diagnostics.withDetails') }}<IconClose aria-hidden="true" />
        </BaseButton>
        <BaseButton
          size="sm"
          v-if="source"
          class="logs__chip"
          type="button"
          :aria-label="t('diagnostics.removeFilter', { value: t(`diagnostics.sources.${source}`) })"
          @click="setSource('')"
        >
          {{ t(`diagnostics.sources.${source}`) }}<IconClose aria-hidden="true" />
        </BaseButton>
        <BaseButton
          size="sm"
          v-if="level"
          class="logs__chip"
          type="button"
          :aria-label="t('diagnostics.removeFilter', { value: t(`diagnostics.${level}`) })"
          @click="level = ''"
        >
          {{ t(`diagnostics.${level}`) }}<IconClose aria-hidden="true" />
        </BaseButton>
        <BaseButton
          size="sm"
          v-if="entityId"
          class="logs__chip"
          type="button"
          :aria-label="t('diagnostics.removeFilter', { value: entityId })"
          @click="entityId = ''; selectedId = ''"
        >
          {{ entityId }}<IconClose aria-hidden="true" />
        </BaseButton>
      </div>
      <div class="logs__summary">
        <span>{{ t('diagnostics.results', { count: filtered.length, total: entries.length }) }}</span><span>{{ t('diagnostics.sessionShort') }}</span>
      </div>
      <div
        class="logs__levels"
        role="group"
        :aria-label="t('diagnostics.levelsLabel')"
      >
        <BaseButton
          size="sm"
          v-for="severity in levels"
          :key="severity"
          class="logs__level"
          :class="[`logs__level--${severity}`, { 'logs__level--active': level === severity }]"
          type="button"
          :pressed="level === severity"
          @click="level = level === severity ? '' : severity"
        >
          <span
            class="logs__severity"
            :class="`logs__severity--${severity}`"
            aria-hidden="true"
          >{{ severity === 'error' ? '×' : severity === 'warning' ? '!' : 'i' }}</span>
          {{ t(`diagnostics.${severity}`) }}<Badge class="logs__count">{{ counts.find(item => item.key === severity)?.count ?? 0 }}</Badge>
        </BaseButton>
        <span class="logs__levels-hint">{{ t('diagnostics.levelsHint') }}</span>
      </div>
      <BaseAlert
        v-show="notice"
        class="logs__notice"
        inline
        tone="info"
        :title="notice"
      />
      <!-- The readonly, native selection surface is the manual fallback when clipboard IPC is unavailable. -->
      <textarea
        v-if="fallback"
        readonly
        :value="fallback"
        :aria-label="t('diagnostics.copyAll')"
        @focus="selectFallback"
      />
      <p
        v-if="dropped"
        class="logs__muted"
      >
        {{ t('diagnostics.dropped', { count: dropped }) }}
      </p>
      <p
        v-if="selectionStatus === 'missing'"
        class="logs__muted"
      >
        {{ t('diagnostics.missing') }}
      </p>
      <div
        v-if="filtered.length && selectionStatus === 'hidden'"
        class="logs__hidden-selection"
      >
        <span>{{ t('diagnostics.selectionFiltered') }}</span><BaseButton
          v-if="!filtersOpen"
          variant="ghost"
          @click="reset"
        >
          {{ t('diagnostics.resetFilters') }}
        </BaseButton>
      </div>
      <BaseEmptyState
        v-if="!filtered.length"
        class="logs__empty"
        inline
        role="none"
        :title="t(entries.length ? 'diagnostics.empty' : 'diagnostics.emptyHistory')"
      >
        <template #icon><IconFilter aria-hidden="true" /></template>
        <BaseButton
          v-if="hasFilters && !filtersOpen"
          variant="ghost"
          @click="reset"
        >
          {{ t('diagnostics.resetFilters') }}
        </BaseButton>
      </BaseEmptyState>
    </template>

    <template #meta="{ entry, time, formattedTime }">
      <span class="logs__metadata">
        <span
          class="logs__severity"
          :class="`logs__severity--${entry.level}`"
          role="img"
          :aria-label="t(`diagnostics.${entry.level}`)"
        >{{ entry.level === 'error' ? '×' : entry.level === 'warning' ? '!' : 'i' }}</span>
        <time
          v-if="time"
          :datetime="time.toISOString()"
        >{{ formattedTime }}</time>
        <span class="logs__source">
          {{ source ? entry.entityId : `${t(`diagnostics.sources.${entry.source}`)}${entry.entityId ? ` / ${entry.entityId}` : ''}` }}
        </span>
        <span
          v-if="entry.repeatCount > 1"
          class="logs__count"
          :aria-label="t('diagnostics.repeated', { count: entry.repeatCount })"
        >×{{ entry.repeatCount }}</span>
      </span>
    </template>

    <template #details="{ entry }">
      <small>{{ entry.code }} · {{ new Date(entry.firstSeenAt).toLocaleString() }}</small>
      <small v-if="entry.repeatCount > 1">{{ t('diagnostics.last') }}: {{ new Date(entry.lastSeenAt).toLocaleString() }}</small>
      <dl
        v-if="entry.fields?.length"
        class="logs__fields"
        :aria-label="t('diagnostics.properties')"
      >
        <template
          v-for="(field, index) in entry.fields"
          :key="`${field.label}-${index}`"
        >
          <dt>{{ field.label }}</dt>
          <dd>{{ field.value }}</dd>
        </template>
      </dl>
      <pre v-if="entry.details && entry.details.trim() !== entry.message.trim()">{{ entry.details }}</pre>
      <div class="logs__entry-actions">
        <BaseButton
          size="sm"
          @click="copy(formatDiagnostics([entry]))"
        >
          <template #icon>
            <IconCopy />
          </template>{{ t('diagnostics.copyEntry') }}
        </BaseButton>
        <BaseButton
          size="sm"
          variant="ghost"
          :aria-expanded="rawId === entry.id"
          @click="rawId = rawId === entry.id ? '' : entry.id"
        >
          {{ t(rawId === entry.id ? 'diagnostics.hideRaw' : 'diagnostics.showRaw') }}
        </BaseButton>
      </div>
      <BaseJsonView
        v-if="rawId === entry.id"
        class="logs__raw"
        :value="entry"
        :label="t('diagnostics.showRaw')"
        :copyable="false"
        :max-height="320"
        switchable
      />
    </template>
  </LogViewer>
</template>
