<script setup lang="ts">
import { TaskProgress } from '@remakelive/ui';
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import type { JobSnapshot } from '@/entities/plugin-package/api/package-types.ts';
import { installErrorKey } from '@/entities/plugin-package/lib/install-error.ts';
import { isActiveJob, jobPercent } from '@/entities/plugin-package/lib/package-format.ts';
import { usePackagesStore } from '@/entities/plugin-package/model/packages-store.ts';
import BaseIconButton from '@/shared/ui/button/BaseIconButton.vue';
import IconClose from '@/shared/ui/icon/icons/IconClose.vue';
import IconDownload from '@/shared/ui/icon/icons/IconDownload.vue';
import IconStop from '@/shared/ui/icon/icons/IconStop.vue';

const SUCCESS_MS = 6000;
const RECENT_MS = 2 * 60 * 1000;

const { t, te } = useI18n();
const packages = usePackagesStore();
const dismissed = ref(new Set<string>());
const mountedAt = Math.floor(Date.now() / 1000) * 1000;

const visible = computed(() =>
  packages.jobs.filter((job) => {
    if (dismissed.value.has(job.id)) return false;
    if (isActiveJob(job)) return true;
    const finishedRecently = job.updatedAt * 1000 >= Math.max(mountedAt, Date.now() - RECENT_MS);
    return finishedRecently && job.error?.code !== 'consent-required';
  }),
);

// Expire completed jobs even when no further store updates arrive.
// Keep failures and active work available for review and cancellation.
watch(visible, (jobs, _, cleanup) => {
  const timers = jobs.filter(job => job.status === 'succeeded').map(job =>
    setTimeout(() => dismiss(job.id), Math.max(0, job.updatedAt * 1000 + SUCCESS_MS - Date.now())));
  cleanup(() => timers.forEach(timer => clearTimeout(timer)));
}, { immediate: true });

function label(job: JobSnapshot): string {
  return t(`packages.jobs.kind.${job.kind}`, {
    id: job.pluginId ?? job.spec ?? '',
    version: job.toVersion ?? '',
  });
}

/** What the strip says after the name: the percentage while running, then the outcome. */
function status(job: JobSnapshot): string {
  if (job.error) {
    const key = installErrorKey(job.error.code);
    return te(key) ? t(key) : job.error.message;
  }
  if (job.status === 'succeeded') return t('packages.jobs.done');
  const percent = jobPercent(job);
  return percent === null ? '' : `${percent}%`;
}

function dismiss(id: string): void {
  dismissed.value = new Set([...dismissed.value, id]);
}
</script>

<template>
  <ul
    v-if="visible.length"
    class="plugin-jobs"
    :aria-label="t('packages.jobs.title')"
  >
    <TaskProgress
      v-for="job in visible"
      :key="job.id"
      as="li"
      compact
      class="plugin-jobs__item"
      :class="`plugin-jobs__item--${job.status}`"
      :state="job.status"
      :label="label(job)"
      :value="jobPercent(job)"
      :progress-label="t(`packages.jobs.stage.${job.stage}`)"
      :status="status(job)"
    >
      <template #icon><IconDownload class="plugin-jobs__icon" /></template>
      <template #actions>
        <BaseIconButton
          v-if="isActiveJob(job)"
          :label="t('common.cancel')"
          size="sm"
          @click="packages.cancelJob(job.id)"
        >
          <IconStop />
        </BaseIconButton>
        <BaseIconButton
          v-else
          :label="t('common.close')"
          size="sm"
          @click="dismiss(job.id)"
        >
          <IconClose />
        </BaseIconButton>
      </template>
    </TaskProgress>
  </ul>
</template>
