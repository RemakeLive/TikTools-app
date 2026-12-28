<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { CatalogRow, SettingsSection } from '@remakelive/ui';
import { isLocale } from '@/shared/i18n/supported-locales.ts';
import { downloadTextFile } from '@/shared/lib/download-file.ts';
import { formatBytes } from '@/shared/lib/format-bytes.ts';
import BaseButton from '@/shared/ui/button/BaseButton.vue';
import BaseIconButton from '@/shared/ui/button/BaseIconButton.vue';
import BaseImportDialog from '@/shared/ui/import-dialog/BaseImportDialog.vue';
import { MANUAL_IMPORT_TAB } from '@/shared/ui/import-dialog/import-types.ts';
import IconCloud from '@/shared/ui/icon/icons/IconCloud.vue';
import IconDownload from '@/shared/ui/icon/icons/IconDownload.vue';
import IconFile from '@/shared/ui/icon/icons/IconFile.vue';
import IconFlow from '@/shared/ui/icon/icons/IconFlow.vue';
import IconGear from '@/shared/ui/icon/icons/IconGear.vue';
import IconLayers from '@/shared/ui/icon/icons/IconLayers.vue';
import IconPuzzle from '@/shared/ui/icon/icons/IconPuzzle.vue';
import IconRefresh from '@/shared/ui/icon/icons/IconRefresh.vue';
import IconUpload from '@/shared/ui/icon/icons/IconUpload.vue';
import type { DocumentFiles, DocumentReview, DocumentRow } from '@/web-app/document-files.ts';
import { accessCopy } from '../model/access-copy.ts';
import { documentCopy } from '../model/document-copy.ts';
import CloudAccountSummary from './CloudAccountSummary.vue';

const props = defineProps<{
  email: string;
  documents: DocumentRow[];
  files?: DocumentFiles;
  desktop?: boolean;
  loading?: boolean;
  failed?: boolean;
  busy?: boolean;
}>();
const emit = defineEmits<{ signOut: []; refresh: [] }>();
const { locale, t } = useI18n();
const language = computed(() => isLocale(locale.value) ? locale.value : 'en');
const copy = computed(() => accessCopy[language.value]);
const labels = computed(() => documentCopy[language.value]);
const icons = { preferences: IconGear, automations: IconFlow, overlay: IconLayers, plugin: IconPuzzle };
const review = shallowRef<DocumentReview>();
const opened = ref(false);
const saving = ref(false);
const source = ref('');
const notice = ref('');
const error = ref('');

function title(row: DocumentRow): string {
  if (row.plugin) return row.plugin.name + ' · ' + row.plugin.version;
  if (row.kind === 'automations') return t('navigation.automations');
  if (row.kind === 'preferences') return t('plugins.catalog.preferences');
  if (row.kind === 'overlay') return 'Stage Alerts';
  return row.id;
}
const revision = (row: DocumentRow) => row.id + ' · r' + row.revision;
const staged = computed(() => {
  const file = review.value;
  if (!file) return [];
  const target = file.target;
  return [{
    key: target.id, label: title({ ...target, kind: file.kind }),
    detail: target.revision ? revision(target) : target.id,
  }];
});

function clear(message = '') {
  review.value = undefined;
  source.value = '';
  error.value = message;
  notice.value = '';
}

function download(row: DocumentRow) {
  if (!props.files) return;
  try {
    const text = props.files.download(row);
    downloadTextFile(row.id + '-r' + row.revision + '.tiktools.json', text);
  } catch {
    if (opened.value) clear(labels.value.conflict);
    else notice.value = labels.value.conflict;
  }
}

function inspect(text: string, filename: string) {
  if (!opened.value || !props.files || saving.value) return;
  clear();
  const file = props.files.review(text);
  if (typeof file === 'string') {
    error.value = labels.value[file];
    return;
  }
  source.value = filename;
  review.value = file;
}

async function save() {
  if (!review.value || props.busy || saving.value) return;
  saving.value = true;
  const result = await review.value.apply();
  saving.value = false;
  clear();
  if (result === 'saved' || !opened.value) {
    opened.value = false;
    notice.value = labels.value[result];
  } else {
    error.value = labels.value[result];
  }
}
</script>

<template>
  <div class="cloud-workspace portable-account" data-guide-scope="account">
    <div class="cloud-workspace__grid">
      <aside class="cloud-workspace__aside" data-guide="account-summary">
        <!-- The web menu already exposes sign-out on every screen. -->
        <CloudAccountSummary :email="email" :busy="busy" :hide-sign-out="!desktop" @sign-out="emit('signOut')" />
        <p v-if="desktop" class="cloud-account__muted">{{ t('account.storedInMemory') }}</p>
      </aside>
      <SettingsSection
        data-guide="account-documents"
        :title="t('cloudLibrary.mine')"
        :description="files ? labels.hint : copy.documentsHint"
        :aria-busy="loading || saving"
      >
        <template #icon><IconCloud /></template>
        <template v-if="desktop || files" #actions>
          <BaseIconButton v-if="desktop" :label="copy.refreshDocuments" :disabled="busy" @click="emit('refresh')">
            <IconRefresh />
          </BaseIconButton>
          <BaseButton v-else variant="primary" :disabled="busy || saving" @click="clear(); opened = true">
            <template #icon><IconUpload :size="16" /></template>
            {{ labels.importFile }}
          </BaseButton>
        </template>
        <p v-if="notice" role="status" class="cloud-account__muted">{{ notice }}</p>
        <p v-if="loading" role="status" class="cloud-account__muted">{{ t('cloudLibrary.loading') }}</p>
        <p v-else-if="failed" role="status" class="cloud-account__muted">{{ t('cloudLibrary.unavailable') }}</p>
        <p v-else-if="!documents.length" class="cloud-account__muted">{{ t('cloudLibrary.empty') }}</p>
        <ul v-else class="portable-account__records">
          <CatalogRow
            v-for="record in documents" :key="record.id"
            :title="record.kind ? title(record) : revision(record)"
            :description="record.kind ? revision(record) : undefined"
          >
            <template #leading>
              <component :is="record.kind ? icons[record.kind] : IconFile" aria-hidden="true" :size="18" />
            </template>
            <template v-if="files" #metadata>
              <span v-if="record.bytes">{{ formatBytes(record.bytes, locale) }}</span>
              <span v-else-if="record.plugin">
                {{ record.plugin.enabled ? t('automations.editor.enabled') : t('automations.editor.disabled') }}
              </span>
              <span v-else>{{ labels.readOnly }}</span>
            </template>
            <template v-if="files" #actions>
              <BaseButton
                v-if="record.bytes"
                :aria-label="t('account.backup.download') + ' ' + record.id"
                :disabled="busy || saving"
                @click="download(record)"
              >
                <template #icon><IconDownload :size="16" /></template>
                {{ t('account.backup.download') }}
              </BaseButton>
              <BaseButton v-else-if="record.plugin" @click="$router.push('/plugins')">
                {{ t('navigation.plugins') }}
              </BaseButton>
            </template>
          </CatalogRow>
        </ul>
      </SettingsSection>
    </div>
    <BaseImportDialog
      v-if="files && opened"
      v-model:open="opened"
      :tab="MANUAL_IMPORT_TAB"
      :tabs="[]"
      :title="labels.importFile"
      :max-bytes="files.fileLimit"
      :staged="staged"
      :staged-source="source"
      :busy="busy || saving"
      :errors="error ? [error] : []"
      :import-label="review?.target.revision ? labels.replace : labels.save"
      @error="clear"
      @clear="clear()"
      @content="inspect"
      @import="save"
    >
      <template v-if="review" #staged-extra>
        <div class="portable-review">
          <p>{{ labels[review.kind] }}</p>
          <BaseButton v-if="review.target.revision" :disabled="busy || saving" @click="download(review.target)">
            <template #icon><IconDownload :size="16" /></template>
            {{ labels.current }}
          </BaseButton>
          <details>
            <summary>{{ labels.preview }}</summary>
            <pre>{{ review.preview }}</pre>
          </details>
        </div>
      </template>
    </BaseImportDialog>
  </div>
</template>
