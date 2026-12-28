<script setup lang="ts">
import { DESKTOP_DOWNLOAD_URL } from '@/shared/lib/product.ts';
import { ownerIpc } from '@/shared/api/owner-ipc.ts';
import { TaskProgress, SettingsSection } from '@remakelive/ui';
import DiagnosticStatusAction from "@/shared/diagnostics/DiagnosticStatusAction.vue";
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useAppUpdaterStore } from '../model/updater-store.ts';
import type { UpdateChannel } from '../api/updater-types.ts';
import BaseButton from '@/shared/ui/button/BaseButton.vue';
import BaseSwitch from '@/shared/ui/switch/BaseSwitch.vue';
import BaseComboBox from '@/shared/ui/combo-box/BaseComboBox.vue';
import SettingsRow from '@/shared/ui/settings-row/SettingsRow.vue';
import IconRefresh from '@/shared/ui/icon/icons/IconRefresh.vue';
import IconDownload from '@/shared/ui/icon/icons/IconDownload.vue';
import IconHardDrive from '@/shared/ui/icon/icons/IconHardDrive.vue';
import IconWarning from '@/shared/ui/icon/icons/IconWarning.vue';

const { t, locale } = useI18n();
const updater = useAppUpdaterStore();
const status = computed(() => updater.status);
const unavailable = computed(() => status.value?.checkSupported === false || /unavailable in this host/i.test(updater.error || status.value?.error?.message || ''));
const matchingChannel = computed(() => updater.preferencesLoaded && status.value?.channel === updater.preferences.channel);
const busy = computed(() => ['checking', 'downloading', 'verifying', 'installing'].includes(status.value?.state ?? ''));
const progress = computed(() => status.value?.totalBytes ? Math.min(100, Math.round(status.value.downloadedBytes * 100 / status.value.totalBytes)) : null);
const checked = computed(() => updater.preferences.lastChecked ? new Date(updater.preferences.lastChecked * 1000).toLocaleString(locale.value) : '');
const channels = computed(() => [
  { value: 'stable' as UpdateChannel, label: t('appUpdater.stable') },
  { value: 'beta' as UpdateChannel, label: t('appUpdater.beta') },
]);
function setChannel(value: UpdateChannel | undefined): void {
  if (value && value !== updater.preferences.channel) void updater.setChannel(value);
}
function install(): void {
  ownerIpc()?.postMessage(JSON.stringify({ type: 'app-update-install', locale: locale.value }));
}
const manual = computed(() => !status.value?.checkSupported || !status.value.installSupported || status.value.state === 'failed');
const checking = computed(() => status.value?.state === 'checking');
const downloading = computed(() => status.value?.state === 'downloading');
const downloadFailed = computed(() => status.value?.state === 'failed' && status.value?.error?.code === 'download_failed');
// A fresh session starts idle: the in-memory outcome is gone, but the
// persisted one still answers "am I up to date?" — shown only for the
// channel it was earned on, never across a switch.
const staleUpToDate = computed(() => status.value?.state === 'idle'
  && updater.preferences.upToDateChannel !== null
  && updater.preferences.upToDateChannel === updater.preferences.channel
  && updater.preferences.lastChecked > 0);
// The install handoff is fire-and-forget by design (the process exits on
// success), so the button must latch its own pending feedback: the user
// otherwise sees a live-looking button while the native confirmation is up.
const installRequested = ref(false);
function requestInstall(): void {
  installRequested.value = true;
  install();
}
</script>

<template>
  <SettingsSection class="app-updater" :title="t('appUpdater.title')">
    <template #icon><IconDownload /></template>
    <template v-if="status || checked" #description>
      <div class="app-updater__facts">
        <p v-if="status">
          {{ t('appUpdater.installed', { version: status.currentVersion }) }}
        </p>
        <p
          v-if="status?.availableVersion && matchingChannel"
          class="app-updater__highlight"
        >
          {{ t('appUpdater.available', { version: status.availableVersion }) }}
        </p>
        <p
          v-if="(status?.state === 'upToDate' && matchingChannel) || staleUpToDate"
          class="app-updater__highlight"
        >
          {{ t('appUpdater.upToDate') }}
        </p>
        <p
          v-if="checked"
          class="app-updater__muted"
        >
          {{ t('appUpdater.lastChecked', { when: checked }) }}
        </p>
      </div>
    </template>
    <template #actions>
      <BaseButton
        :disabled="busy || !updater.preferencesLoaded || !status?.checkSupported"
        :aria-label="t('appUpdater.check')"
        @click="updater.check()"
      >
        <template #icon>
          <IconRefresh :class="{ 'motion-spin': checking }" />
        </template>
        {{ checking ? t('appUpdater.checking') : t('appUpdater.check') }}
      </BaseButton>
      <BaseButton
        v-if="(status?.state === 'available' || downloadFailed) && status?.installSupported && matchingChannel"
        :variant="downloadFailed ? 'danger' : 'default'"
        :disabled="busy"
        :aria-label="t(downloadFailed ? 'appUpdater.retryDownload' : 'appUpdater.download')"
        @click="updater.download()"
      >
        <template #icon>
          <IconWarning v-if="downloadFailed" />
          <IconDownload v-else />
        </template>
        {{ t(downloadFailed ? 'appUpdater.retryDownload' : 'appUpdater.download') }}
      </BaseButton>
      <BaseButton
        v-if="status?.state === 'readyToInstall' && status.installSupported && matchingChannel"
        variant="primary"
        :disabled="installRequested"
        :aria-label="t('appUpdater.install')"
        @click="requestInstall"
      >
        <template #icon>
          <IconHardDrive :class="{ 'motion-pulse': installRequested }" />
        </template>
        {{ installRequested ? t('appUpdater.installing') : t('appUpdater.install') }}
      </BaseButton>
    </template>
    <TaskProgress
      v-if="downloading || status?.state === 'verifying' || status?.state === 'installing'"
      class="app-updater__progress"
      :label="t(downloading ? 'appUpdater.downloading' : status?.state === 'verifying' ? 'appUpdater.verifying' : 'appUpdater.closing')"
      :status="downloading && progress !== null ? t('appUpdater.progress', { percent: progress }) : ''"
      :value="downloading ? progress : null"
    >
      <template #icon>
        <IconDownload v-if="downloading" />
        <IconHardDrive v-else />
      </template>
    </TaskProgress>
    <SettingsRow
      for="app-update-channel"
      :label="t('appUpdater.channel')"
    >
      <BaseComboBox
        id="app-update-channel"
        class="app-updater__channel"
        :model-value="updater.preferences.channel"
        :options="channels"
        :disabled="busy || !updater.preferencesLoaded"
        @update:model-value="setChannel"
      />
    </SettingsRow>
    <SettingsRow
      for="app-update-automatic"
      :label="t('appUpdater.automaticChecks')"
      :description="t('formsDesign.automaticChecksHint')"
      toggle
    >
      <BaseSwitch
        id="app-update-automatic"
        :aria-label="t('appUpdater.automaticChecks')"
        :model-value="updater.preferences.automaticChecks"
        :disabled="!updater.preferencesLoaded"
        @update:model-value="updater.setPreference('automaticChecks', $event)"
      />
    </SettingsRow>
    <SettingsRow
      for="app-update-notifications"
      :label="t('appUpdater.notifications')"
      :description="t('formsDesign.notificationsHint')"
      toggle
    >
      <BaseSwitch
        id="app-update-notifications"
        :aria-label="t('appUpdater.notifications')"
        :model-value="updater.preferences.notifications"
        :disabled="!updater.preferencesLoaded"
        @update:model-value="updater.setPreference('notifications', $event)"
      />
    </SettingsRow>
    <template v-if="manual || updater.error || status?.error || (status?.releaseNotes && matchingChannel)" #footer>
      <p
        v-if="status?.releaseNotes && matchingChannel"
        class="app-updater__notes"
      >
        {{ status.releaseNotes }}
      </p>
      <DiagnosticStatusAction
        v-if="updater.error || status?.error"
        :label="t(unavailable ? 'diagnostics.updaterUnavailable' : 'diagnostics.updateFailed')"
        source="updates"
        :tone="unavailable ? 'info' : 'error'"
      />
      <p v-if="status?.state === 'failed' && status.error?.code === 'download_failed'">
        {{ t('appUpdater.retryHelp') }}
      </p>
      <p
        v-if="manual"
        class="app-updater__muted"
      >
        {{ t(status?.state === 'failed' && status.installSupported ? 'appUpdater.manualRecovery' : 'appUpdater.manual') }} <a
          class="app-updater__url"
          :href="DESKTOP_DOWNLOAD_URL"
        >{{ DESKTOP_DOWNLOAD_URL }}</a>
      </p>
    </template>
  </SettingsSection>
</template>
