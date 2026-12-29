<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef, useTemplateRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { SettingsSection } from '@remakelive/ui';
import { isLocale } from '@/shared/i18n/supported-locales.ts';
import { downloadFile, downloadTextFile } from '@/shared/lib/download-file.ts';
import { formatBytes } from '@/shared/lib/format-bytes.ts';
import BaseButton from '@/shared/ui/button/BaseButton.vue';
import BaseIconButton from '@/shared/ui/button/BaseIconButton.vue';
import BaseImportDialog from '@/shared/ui/import-dialog/BaseImportDialog.vue';
import { MANUAL_IMPORT_TAB } from '@/shared/ui/import-dialog/import-types.ts';
import IconArchive from '@/shared/ui/icon/icons/IconArchive.vue';
import IconCloud from '@/shared/ui/icon/icons/IconCloud.vue';
import IconDownload from '@/shared/ui/icon/icons/IconDownload.vue';
import IconRefresh from '@/shared/ui/icon/icons/IconRefresh.vue';
import IconUpload from '@/shared/ui/icon/icons/IconUpload.vue';
import type { HostedWorkspace } from '@/shared/model/hosted-workspace.ts';
import type { DocumentFiles, DocumentReview, DocumentRow } from '@/web-app/document-files.ts';
import { accessCopy } from '../model/access-copy.ts';
import { documentArchive, documentName } from '../model/document-archive.ts';
import { documentCopy } from '../model/document-copy.ts';
import PortableDocumentList from './PortableDocumentList.vue';
import CloudAccountSummary from './CloudAccountSummary.vue';
import HostedPlanPanel from './HostedPlanPanel.vue';
import HostedPrivacy from './HostedPrivacy.vue';

const props = defineProps<{
  email: string;
  documents: DocumentRow[];
  files?: DocumentFiles;
  membership?: HostedWorkspace['membership'];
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
const planPanel = useTemplateRef<InstanceType<typeof HostedPlanPanel>>('planPanel');
const review = shallowRef<DocumentReview>();
const opened = ref(false);
const saving = ref(false);
const source = ref('');
const notice = ref('');
const error = ref('');
const exporting = ref(false);
const portable = computed(() => props.documents.filter(row => row.bytes));
const size = computed(() => portable.value.reduce((sum, row) => sum + (row.bytes ?? 0), 0));
let disposed = false;
onBeforeUnmount(() => { disposed = true; });

async function archive() {
  if (!props.files || exporting.value || saving.value || props.busy) return;
  exporting.value = true;
  notice.value = '';
  try {
    const file = await documentArchive(props.files);
    if (!disposed) downloadFile('remakelive-studio-documents.zip', file);
  } catch {
    notice.value = labels.value.archiveFailed;
  } finally {
    exporting.value = false;
  }
}

function title(row: DocumentRow): string {
  if (row.plugin) return row.plugin.name + ' · ' + row.plugin.version;
  if (row.kind === 'automations') return t('navigation.automations');
  if (row.kind === 'preferences') return t('plugins.catalog.preferences');
  if (row.kind === 'overlay') return labels.value.overlayLabel;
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
    downloadTextFile(documentName(row), text);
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
    <HostedPlanPanel v-if="membership" :key="email" ref="planPanel" :api="membership" :email="email" />
    <div
      class="cloud-workspace__grid"
      :class="{
        'portable-account__grid--export': !membership && files && portable.length,
        'portable-account__grid--hosted': membership,
      }"
    >
      <aside v-if="!membership" class="cloud-workspace__aside">
        <!-- The web menu already exposes sign-out on every screen. -->
        <CloudAccountSummary data-guide="account-summary" :email="email" :busy="busy" :hide-sign-out="!desktop" @sign-out="emit('signOut')" />
        <p v-if="desktop" class="cloud-account__muted">{{ t('account.storedInMemory') }}</p>
        <slot name="security" />
      </aside>
      <SettingsSection
        class="portable-account__documents"
        data-guide="account-documents"
        :title="t('cloudLibrary.mine')"
        :description="files ? (portable.length ? labels.hint : undefined) : copy.documentsHint"
        :aria-busy="loading || saving"
      >
        <template #icon><IconCloud /></template>
        <template v-if="desktop || files" #actions>
          <BaseIconButton v-if="desktop" :label="copy.refreshDocuments" :disabled="busy" @click="emit('refresh')">
            <IconRefresh />
          </BaseIconButton>
          <BaseButton v-else variant="primary" :disabled="busy || saving || exporting" @click="clear(); opened = true">
            <template #icon><IconUpload :size="16" /></template>
            {{ labels.importFile }}
          </BaseButton>
        </template>
        <p v-if="notice" role="status" class="cloud-account__muted">{{ notice }}</p>
        <p v-if="loading" role="status" class="cloud-account__muted">{{ t('cloudLibrary.loading') }}</p>
        <p v-else-if="failed" role="status" class="cloud-account__muted">{{ t('cloudLibrary.unavailable') }}</p>
        <p v-else-if="!documents.length" class="cloud-account__muted">{{ files ? labels.empty : t('cloudLibrary.empty') }}</p>
        <PortableDocumentList
          v-else :rows="documents" :files="files" :title="title"
          :disabled="busy || saving || exporting"
          @download="download"
          @conflict="notice = labels.conflict"
        />
      </SettingsSection>
      <SettingsSection v-if="files && portable.length" :title="labels.exportable" class="portable-account__export">
        <template #icon><IconArchive /></template>
        <div class="portable-account__totals">
          <span>{{ portable.length }} × JSON</span>
          <strong>{{ formatBytes(size, locale) }}</strong>
        </div>
        <BaseButton block :disabled="busy || saving || exporting" :aria-busy="exporting" @click="archive">
          <template #icon><IconDownload :size="16" /></template>
          {{ labels.archive }}
        </BaseButton>
        <p class="cloud-account__muted">{{ labels.archiveHint }}</p>
      </SettingsSection>
    </div>
    <HostedPrivacy v-if="membership && planPanel?.membership" :api="membership" :membership="planPanel.membership" />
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
