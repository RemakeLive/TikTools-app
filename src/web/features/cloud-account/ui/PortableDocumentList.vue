<script setup lang="ts">
import { computed, ref, shallowRef, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { CatalogRow } from '@remakelive/ui';
import { isLocale } from '@/shared/i18n/supported-locales.ts';
import { formatBytes } from '@/shared/lib/format-bytes.ts';
import BaseButton from '@/shared/ui/button/BaseButton.vue';
import BaseIconButton from '@/shared/ui/button/BaseIconButton.vue';
import CollectionToolbar from '@/shared/ui/collection-toolbar/CollectionToolbar.vue';
import BaseCompactSelect from '@/shared/ui/combo-box/BaseCompactSelect.vue';
import BaseDialog from '@/shared/ui/dialog/BaseDialog.vue';
import BaseEmptyState from '@/shared/ui/empty-state/BaseEmptyState.vue';
import BaseJsonView from '@/shared/ui/json/BaseJsonView.vue';
import BaseTextField from '@/shared/ui/text-field/BaseTextField.vue';
import IconDownload from '@/shared/ui/icon/icons/IconDownload.vue';
import IconEye from '@/shared/ui/icon/icons/IconEye.vue';
import IconFile from '@/shared/ui/icon/icons/IconFile.vue';
import IconFlow from '@/shared/ui/icon/icons/IconFlow.vue';
import IconGear from '@/shared/ui/icon/icons/IconGear.vue';
import IconLayers from '@/shared/ui/icon/icons/IconLayers.vue';
import IconPuzzle from '@/shared/ui/icon/icons/IconPuzzle.vue';
import IconSearch from '@/shared/ui/icon/icons/IconSearch.vue';
import type { DocumentFiles, DocumentRow } from '@/web-app/document-files.ts';
import { documentCopy } from '../model/document-copy.ts';

const props = defineProps<{
  rows: DocumentRow[];
  files?: DocumentFiles;
  title: (row: DocumentRow) => string;
  disabled?: boolean;
}>();
const emit = defineEmits<{ download: [row: DocumentRow]; conflict: [] }>();
const { t, locale } = useI18n();
const labels = computed(() => documentCopy[isLocale(locale.value) ? locale.value : 'en']);
const icons = { preferences: IconGear, automations: IconFlow, overlay: IconLayers, plugin: IconPuzzle };
const query = ref('');
const filter = ref('');
const sort = ref('name');
const preview = shallowRef<{ row: DocumentRow; source: string }>();
const sorts = computed(() => [
  { value: 'name', label: t('automations.library.sorts.name') },
  { value: 'name-desc', label: t('automations.library.sorts.name-desc') },
  { value: 'size', label: t('account.backup.columns.size') },
]);
const kind = (row: DocumentRow) => row.kind ?? 'other';
const filters = computed(() => {
  const groups = new Map<string, string>();
  for (const row of props.rows) {
    const label = row.plugin ? t('navigation.plugins') : row.kind ? props.title(row) : labels.value.readOnly;
    groups.set(kind(row), label);
  }
  return [
    { value: '', label: labels.value.allTypes },
    ...Array.from(groups, ([value, label]) => ({ value, label })),
  ];
});
const visible = computed(() => {
  if (!props.files) return props.rows;
  const term = query.value.trim().toLocaleLowerCase(locale.value);
  const order = new Intl.Collator(locale.value, { numeric: true, sensitivity: 'base' });
  return props.rows.filter(row => {
    if (filter.value && filter.value !== kind(row)) return false;
    return !term || [props.title(row), row.id].some(value => value.toLocaleLowerCase(locale.value).includes(term));
  }).sort((a, b) => {
    if (sort.value === 'size' && a.bytes !== b.bytes) return (b.bytes ?? 0) - (a.bytes ?? 0);
    const result = order.compare(props.title(a), props.title(b)) || order.compare(a.id, b.id);
    return sort.value === 'name-desc' ? -result : result;
  });
});

watch(() => props.rows, () => {
  preview.value = undefined;
  if (!filters.value.some(option => option.value === filter.value)) filter.value = '';
});

function inspect(row: DocumentRow) {
  if (props.disabled || !props.files || !row.bytes) return;
  try {
    // The very same validated representation is used for preview and download.
    preview.value = { row, source: props.files.download(row) };
  } catch {
    emit('conflict');
  }
}
</script>

<template>
  <CollectionToolbar
    v-if="files"
    class="portable-account__toolbar"
    :label="t('catalogToolbar.filters')"
    :count="visible.length + ' / ' + rows.length"
  >
    <template #search>
      <BaseTextField v-model="query" type="search" :placeholder="labels.search" :aria-label="labels.search">
        <template #prefix><IconSearch :size="16" /></template>
      </BaseTextField>
    </template>
    <BaseCompactSelect
      v-if="filters.length > 2"
      v-model="filter"
      :options="filters"
      :aria-label="t('cloudLibrary.kind')"
    />
    <BaseCompactSelect v-model="sort" :options="sorts" :aria-label="t('automations.library.sort')" />
  </CollectionToolbar>
  <BaseEmptyState v-if="!visible.length" :title="t('cloudLibrary.empty')" inline>
    <template #icon><IconSearch /></template>
    <BaseButton @click="query = ''; filter = ''">{{ t('catalogToolbar.reset') }}</BaseButton>
  </BaseEmptyState>
  <ul v-else class="portable-account__records">
    <CatalogRow
      v-for="row in visible" :key="row.id"
      :title="row.kind ? title(row) : row.id + ' · r' + row.revision"
      :description="row.kind ? row.id + ' · r' + row.revision : undefined"
      :openable="!!(files && row.bytes && !disabled)"
      @open="inspect(row)"
    >
      <template #leading>
        <component :is="row.kind ? icons[row.kind] : IconFile" aria-hidden="true" :size="18" />
      </template>
      <template v-if="files" #metadata>
        <span v-if="row.bytes">{{ formatBytes(row.bytes, locale) }}</span>
        <span v-else-if="row.plugin">
          {{ row.plugin.enabled ? t('automations.editor.enabled') : t('automations.editor.disabled') }}
        </span>
        <span v-else>{{ labels.readOnly }}</span>
      </template>
      <template v-if="files" #actions>
        <BaseIconButton
          v-if="row.bytes"
          :label="t('account.backup.download') + ' ' + row.id"
          :disabled="disabled"
          @click="emit('download', row)"
        >
          <IconDownload />
        </BaseIconButton>
        <BaseButton v-else-if="row.plugin" @click="$router.push('/plugins')">{{ t('navigation.plugins') }}</BaseButton>
      </template>
      <template v-if="files && row.bytes" #trailing><IconEye :size="16" /></template>
    </CatalogRow>
  </ul>
  <BaseDialog
    v-if="preview"
    :open="true"
    :title="title(preview.row)"
    :width="720"
    @update:open="preview = undefined"
  >
    <div class="portable-review">
      <p class="cloud-account__muted">
        {{ preview.row.id }} · {{ t('cloudLibrary.revision', { revision: preview.row.revision }) }}
        · {{ formatBytes(preview.row.bytes ?? 0, locale) }}
      </p>
      <BaseJsonView :source="preview.source" :label="preview.row.id" switchable max-height="50dvh" />
    </div>
    <template #footer>
      <BaseButton @click="preview = undefined">{{ t('common.close') }}</BaseButton>
      <BaseButton variant="primary" :disabled="disabled" @click="emit('download', preview.row)">
        <template #icon><IconDownload :size="16" /></template>
        {{ t('account.backup.download') }}
      </BaseButton>
    </template>
  </BaseDialog>
</template>
