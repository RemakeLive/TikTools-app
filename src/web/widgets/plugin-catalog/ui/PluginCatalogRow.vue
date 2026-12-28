<script setup lang="ts">
import { Badge, CatalogRow } from '@remakelive/ui';
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { PluginStatus } from '@automation/behavior/types.ts';
import { usePluginsStore } from '@/entities/plugin/model/plugins-store.ts';
import type { PluginsPanelTab } from '@/entities/plugin/lib/plugin-catalog.ts';
import type { PluginCommand } from '@/entities/plugin/lib/plugin-menu.ts';
import { localizedText } from '@/shared/i18n/i18n.ts';
import { vTooltip } from '@/shared/ui/tooltip/v-tooltip.ts';
import BaseButton from '@/shared/ui/button/BaseButton.vue';
import BaseIconButton from '@/shared/ui/button/BaseIconButton.vue';
import IconChevronRight from '@/shared/ui/icon/icons/IconChevronRight.vue';
import IconDownload from '@/shared/ui/icon/icons/IconDownload.vue';
import IconLock from '@/shared/ui/icon/icons/IconLock.vue';
import IconPlay from '@/shared/ui/icon/icons/IconPlay.vue';
import IconPuzzle from '@/shared/ui/icon/icons/IconPuzzle.vue';
import IconUpload from '@/shared/ui/icon/icons/IconUpload.vue';
import IconWarning from '@/shared/ui/icon/icons/IconWarning.vue';
import IconZap from '@/shared/ui/icon/icons/IconZap.vue';
import BaseSwitch from '@/shared/ui/switch/BaseSwitch.vue';

type Row = import('../model/catalog-types.ts').CatalogRow;
const props = defineProps<{ row: Row; tab: PluginsPanelTab; checkingUpdates?: boolean; installDisabled?: boolean }>();
const emit = defineEmits<{ open: [key: string]; command: [id: string, command: PluginCommand]; update: [id: string, version?: string] }>();
const { t } = useI18n();
const pluginsStore = usePluginsStore();
/** Enable/disable blocks until the plugin process is up; the switch shows the
 * target state while the RPC is in flight instead of appearing frozen. */
const enabledPending = computed(() =>
  props.row.kind === 'local' ? pluginsStore.pendingEnabled.get(props.row.plugin.descriptor.id) : undefined,
);
const effectiveEnabled = computed(() =>
  props.row.kind === 'local' ? (enabledPending.value ?? props.row.plugin.enabled) : false,
);
const actionableUpdate = computed(() => {
  if (props.row.kind !== 'local' || !props.row.plugin.installed) return null;
  const update = props.row.update;
  return update?.latest && update.latestStatus === 'approved' ? update : null;
});
function rowName(row: Row): string {
  if (row.kind === 'managed') return row.entry.title;
  if (row.kind === 'local') return localizedText(row.plugin.descriptor.name);
  if (row.kind === 'remote') return row.entry.name;
  return row.plugin ? localizedText(row.plugin.descriptor.name) : row.update.id;
}

function sourceLabel(plugin: PluginStatus): string {
  return t(`plugins.details.sources.${plugin.descriptor.source ?? 'builtin'}`);
}

function rowSub(row: Row): string {
  if (row.kind === 'managed') return row.entry.summary;
  if (row.kind === 'remote') {
    return [row.entry.publisher, row.entry.description].filter((part): part is string => Boolean(part)).join(' · ') || row.entry.registry;
  }
  if (row.kind === 'update') return row.update.registry;
  return props.tab === 'installed' ? `${sourceLabel(row.plugin)} · ${row.plugin.descriptor.version}` : sourceLabel(row.plugin);
}


</script>

<template>
  <CatalogRow
    class="plugin-catalog__row"
    :class="{ 'plugin-catalog__row--off': row.kind === 'local' && row.plugin.installed && !effectiveEnabled }"
    :muted="row.kind === 'local' && row.plugin.installed && !effectiveEnabled"
    :data-plugin-key="row.key"
    :data-plugin-id="row.kind === 'managed' ? row.key : undefined"
    :data-locked="row.kind === 'managed' ? String(Boolean(row.entry.unavailable)) : undefined"
    :title="rowName(row)"
    :description="rowSub(row)"
    :openable="row.kind !== 'managed'"
    body-class="plugin-catalog__open"
    title-class="plugin-catalog__name"
    description-class="plugin-catalog__sub"
    @open="emit('open', row.key)"
  >
    <template v-if="row.kind !== 'update'" #leading>
      <BaseSwitch
        v-if="row.kind === 'local' && row.plugin.installed"
        class="plugin-catalog__control"
        :model-value="effectiveEnabled"
        :disabled="enabledPending !== undefined"
        :aria-label="t('plugins.catalog.enable', { name: rowName(row) })"
        @update:model-value="emit('command', row.plugin.descriptor.id, 'toggle-enabled')"
      />
      <span
        v-else
        class="plugin-catalog__kind"
        aria-hidden="true"
      >
        <IconLock v-if="row.kind === 'managed' && row.entry.unavailable" />
        <IconPuzzle v-else />
      </span>
    </template>
    <template #metadata>
      <template v-if="row.kind === 'local'">
        <Badge
          v-if="actionableUpdate"
          class="plugin-catalog__chip plugin-catalog__chip--accent plugin-catalog__control"
        >
          {{ actionableUpdate.current }} → {{ actionableUpdate.latest }}
        </Badge>
        <Badge
          v-if="tab === 'installed' && !row.plugin.available"
          v-tooltip="row.plugin.unavailableReason ?? t('plugins.state.unavailable')"
          class="plugin-catalog__chip plugin-catalog__chip--warning plugin-catalog__control"
        >
          <IconWarning />
          {{ t('plugins.catalog.unavailable') }}
        </Badge>
        <template v-if="tab === 'installed'">
          <span
            v-tooltip="t('plugins.details.actions')"
            class="plugin-catalog__meta plugin-catalog__control plugin-catalog__hover-detail"
            role="img"
            :aria-label="`${t('plugins.details.actions')}: ${row.plugin.descriptor.actionTypeIds.length}`"
          >
            <IconPlay :size="14" />{{ row.plugin.descriptor.actionTypeIds.length }}
          </span>
          <span
            v-tooltip="t('plugins.details.events')"
            class="plugin-catalog__meta plugin-catalog__control plugin-catalog__hover-detail"
            role="img"
            :aria-label="`${t('plugins.details.events')}: ${row.plugin.descriptor.eventTypeIds.length}`"
          >
            <IconZap :size="14" />{{ row.plugin.descriptor.eventTypeIds.length }}
          </span>
        </template>
        <template v-else>
          <span class="plugin-catalog__meta plugin-catalog__mono">{{ row.plugin.descriptor.version }}</span>
        </template>
      </template>

      <template v-else-if="row.kind === 'remote'">
        <span class="plugin-catalog__meta plugin-catalog__mono">{{ row.entry.latest }}</span>
        <Badge
          v-if="row.entry.registry.startsWith('gh-')"
          class="plugin-catalog__chip plugin-catalog__chip--muted"
        >
          gh
        </Badge>
        <Badge
          v-if="row.entry.channel === 'beta'"
          class="plugin-catalog__chip plugin-catalog__chip--warning"
        >
          {{ t('plugins.catalog.betaChannel') }}
        </Badge>
      </template>

      <template v-else-if="row.kind === 'update'">
        <Badge
          v-if="row.update.currentStatus !== 'approved'"
          class="plugin-catalog__chip plugin-catalog__chip--warning plugin-catalog__control"
        >
          {{ t(`packages.liveStatus.${row.update.currentStatus ?? 'unknown'}`) }}
        </Badge>
        <Badge
          v-if="row.update.advisory"
          class="plugin-catalog__chip plugin-catalog__chip--warning plugin-catalog__control"
        >{{ t(`packages.advisory.${row.update.advisory.severity}`) }}</Badge>
        <Badge
          v-if="row.update.latest && row.update.latestStatus !== 'approved'"
          class="plugin-catalog__chip plugin-catalog__chip--warning plugin-catalog__control"
        >
          {{ t(`packages.liveStatus.${row.update.latestStatus ?? 'unknown'}`) }}
        </Badge>
        <span class="plugin-catalog__meta plugin-catalog__mono">
          {{ row.update.latest ? `${row.update.current} → ${row.update.latest}` : row.update.current }}
        </span>
      </template>

    </template>
    <template #actions>
      <BaseButton
        v-if="row.kind === 'managed'"
        size="sm"
        :variant="row.entry.unavailable ? 'default' : 'primary'"
        :title="row.entry.unavailable"
        :disabled="installDisabled || Boolean(row.entry.unavailable)"
        @click="emit('open', row.key)"
      >{{ row.entry.installed ? t('plugins.menu.open') : t('plugins.details.install') }}</BaseButton>
      <BaseIconButton
        v-if="row.kind === 'local' && actionableUpdate"
        class="plugin-catalog__control"
        :label="t('plugins.catalog.update', { name: rowName(row) })"
        variant="default"
        size="sm"
        :disabled="checkingUpdates"
        @click="emit('update', actionableUpdate.id, actionableUpdate.latest)"
      >
        <IconUpload />
      </BaseIconButton>
      <BaseIconButton
        v-if="row.kind === 'local' && tab !== 'installed'"
        class="plugin-catalog__control"
        :label="t('plugins.catalog.installPlugin', { name: rowName(row) })"
        variant="default"
        size="sm"
        :disabled="!row.plugin.available"
        @click="emit('command', row.plugin.descriptor.id, 'install')"
      >
        <IconDownload />
      </BaseIconButton>
      <BaseIconButton
        v-if="row.kind === 'remote'"
        class="plugin-catalog__control"
        :label="t('plugins.catalog.installPlugin', { name: rowName(row) })"
        :hint="t('packages.remote.install')"
        variant="default"
        size="sm"
        @click="emit('open', row.key)"
      >
        <IconDownload />
      </BaseIconButton>
      <BaseIconButton
        v-if="row.kind === 'update' && row.update.latest"
        class="plugin-catalog__control"
        :label="t('plugins.catalog.update', { name: rowName(row) })"
        variant="default"
        size="sm"
        :disabled="checkingUpdates || row.update.latestStatus !== 'approved'"
        @click="emit('update', row.update.id, row.update.latest)"
      >
        <IconUpload />
      </BaseIconButton>
    </template>
    <template v-if="row.kind !== 'managed'" #trailing>
      <IconChevronRight class="plugin-catalog__chevron" />
    </template>
  </CatalogRow>
</template>
