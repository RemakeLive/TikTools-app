import { ownerIpc } from '@/shared/api/owner-ipc.ts';
import { defineStore } from 'pinia';
import { computed, onScopeDispose, ref, shallowRef } from 'vue';
import { useAutomationStore } from '@/entities/automation/model/automation-store.ts';
import { errorMessage } from '@/shared/api/control-client.ts';
import { useControlClient } from '@/shared/api/use-control-client.ts';
import { useLocaleStore } from '@/shared/i18n/locale-store.ts';
import type {
  InstallError,
  InstallReceipt,
  JobSnapshot,
  JobStage,
  PackagePreview,
  PackageSpecInput,
  PluginVersions,
  UpdatePolicy,
  UpdateReport,
} from '../api/package-types.ts';
import { installFailure, isPackagePreview, reviewFromError } from '../lib/install-error.ts';
import { isActiveJob } from '../lib/package-format.ts';
import { createPackageRegistryState } from './package-registry-state.ts';
import { createPackageUpdateReport } from './package-update-report.ts';

const MAX_JOBS = 50;
const JOB_STAGES: JobStage[] = ['queued', 'resolve', 'download', 'verify', 'extract', 'activate', 'cleanup', 'done'];

function jobPhase(job: JobSnapshot): number {
  if (job.status === 'queued') return 0;
  if (job.status === 'running') return 1;
  return 2;
}

// The installer timestamps in whole seconds. Failures and cancellations retain
// their last stage, and progress resets when the installer changes stages.
function compareJobState(a: JobSnapshot, b: JobSnapshot): number {
  return a.updatedAt - b.updatedAt
    || jobPhase(a) - jobPhase(b)
    || JOB_STAGES.indexOf(a.stage) - JOB_STAGES.indexOf(b.stage)
    || (a.progress?.done ?? 0) - (b.progress?.done ?? 0);
}

// JobRegistry.start stamps job-<createdAt seconds>-<increasing u64>.
function installerSequence(job: JobSnapshot): bigint | undefined {
  const match = /^job-([0-9]+)-([1-9][0-9]{0,19})$/.exec(job.id);
  if (!match?.[2] || match[1] !== String(job.createdAt)) return undefined;
  const sequence = BigInt(match[2]);
  return sequence <= 0xffff_ffff_ffff_ffffn ? sequence : undefined;
}

// Keep the registry's newest-first list intact. Only place missing events,
// using the sequence for ties when both IDs follow the installer contract.
function insertJob(jobs: JobSnapshot[], job: JobSnapshot): void {
  const sequence = installerSequence(job);
  let index = 0;
  for (const [position, entry] of jobs.entries()) {
    if (entry.createdAt < job.createdAt) break;
    if (entry.createdAt === job.createdAt) {
      if (sequence === undefined) break;
      const other = installerSequence(entry);
      if (other === undefined) continue;
      if (other < sequence) break;
    }
    index = position + 1;
  }
  jobs.splice(index, 0, job);
}

export type ReviewMode = 'install' | 'update';

export interface ReviewState {
  open: boolean;
  mode: ReviewMode;
  loading: boolean;
  submitting: boolean;
  spec: PackageSpecInput | null;
  preview: PackagePreview | null;
  error: InstallError | null;
}

function closedReview(): ReviewState {
  return {
    open: false,
    mode: 'install',
    loading: false,
    submitting: false,
    spec: null,
    preview: null,
    error: null,
  };
}

export const usePackagesStore = defineStore('plugin-packages', () => {
  const client = useControlClient();
  const automation = useAutomationStore();
  const locale = useLocaleStore();
  const registry = createPackageRegistryState(client);
  const updateReport = createPackageUpdateReport(client);
  const { updates, checkingUpdates, updatesError, updateCount, loadUpdates, checkUpdates } = updateReport;

  const jobs = shallowRef<JobSnapshot[]>([]);
  const receipts = ref<Record<string, InstallReceipt>>({});
  const receiptsError = ref('');
  const jobsError = ref('');
  let receiptsRequest = 0;
  let jobsRequest = 0;
  const versions = ref<Record<string, PluginVersions>>({});
  const versionsError = ref<Record<string, string>>({});
  const review = ref<ReviewState>(closedReview());
  const versionRequests = new Map<string, number>();
  const pendingUpdates = new Map<string, { pluginId: string; version?: string }>();
  let subscribed = false;
  let reviewRequest = 0;
  // A succeeded job can arrive both as an RPC result and as a `plugin.job`
  // topic. The native dialog itself is one-shot too, but avoid double posting.
  const restartPromptedJobs = new Set<string>();

  const activeJobs = computed(() => jobs.value.filter(isActiveJob));

  function upsertJob(job: JobSnapshot): void {
    const next = [...jobs.value];
    const index = next.findIndex((entry) => entry.id === job.id);
    const current = next[index];
    if (current && compareJobState(job, current) < 0) return;
    if (current) next[index] = job;
    else insertJob(next, job);
    jobs.value = next.slice(0, MAX_JOBS);
    if (job.status === 'succeeded') {
      void automation.refresh();
      void loadReceipts();
      if (job.pluginId && versions.value[job.pluginId]) void loadVersions(job.pluginId);
      if (updates.value && job.pluginId) {
        updates.value = {
          ...updates.value,
          updates: updates.value.updates.filter((entry) => entry.id !== job.pluginId),
        };
      }
      if (job.requiresAppRestart && !restartPromptedJobs.has(job.id)) {
        restartPromptedJobs.add(job.id);
        // Only native libraries and napi addons need this; the host owns the
        // confirmation and the relaunch (legacy `app-restart` IPC).
        const ipc = ownerIpc();
        if (ipc) {
          ipc.postMessage(JSON.stringify({ type: 'app-restart', locale: locale.locale }));
        }
      }
    }
    const pending = pendingUpdates.get(job.id);
    if (pending && job.status !== 'queued' && job.status !== 'running') {
      pendingUpdates.delete(job.id);
      const preview = job.error ? reviewFromError(job.error) : null;
      if (preview) {
        review.value = {
          ...closedReview(),
          open: true,
          mode: 'update',
          spec: { kind: 'registry', id: pending.pluginId, version: preview.version },
          preview,
        };
      }
    }
  }

  // The control client reports both event loss and transport recovery via onGap.
  onScopeDispose(client.onGap(() => {
    if (!subscribed) return;
    void loadJobs();
    void loadReceipts();
  }));

  function subscribe(): void {
    if (subscribed) return;
    subscribed = true;
    client.onTopic<{ job: JobSnapshot }>('plugin.job', (data) => {
      if (data?.job) upsertJob(data.job);
    });
    client.onTopic<{ report: UpdateReport }>('plugin.updates', (data) => {
      // Notifications may be delayed or share a wall-clock timestamp. Treat
      // them as invalidations and read the host's current report instead.
      if (!data?.report) return;
      updateReport.invalidateFromNotification();
    });
    client.onTopic('plugin.updated', () => void automation.refresh());
  }

  async function initialize(): Promise<void> {
    subscribe();
    await Promise.all([loadReceipts(), loadJobs(), loadUpdates()]);
  }

  async function loadReceipts(): Promise<void> {
    const request = ++receiptsRequest;
    const previous = receipts.value;
    try {
      const result = await client.call<{ receipts: InstallReceipt[] }>('plugins.packages.receipts', {});
      if (request !== receiptsRequest) return;
      const next = Object.fromEntries(result.receipts.map((receipt) => [receipt.id, receipt]));
      // setPolicy replaces individual receipts while this snapshot is in flight.
      for (const [id, receipt] of Object.entries(receipts.value)) {
        if (receipt !== previous[id]) next[id] = receipt;
      }
      receipts.value = next;
      receiptsError.value = '';
    } catch (failure) {
      if (request === receiptsRequest) receiptsError.value = errorMessage(failure);
    }
  }

  async function loadJobs(): Promise<void> {
    const request = ++jobsRequest;
    const previous = new Set(jobs.value);
    try {
      const result = await client.call<{ jobs: JobSnapshot[] }>('plugins.jobs.list', {});
      if (request !== jobsRequest) return;
      const listed = new Map(result.jobs.map((job) => [job.id, job]));
      const added: JobSnapshot[] = [];
      for (const job of jobs.value) {
        const snapshot = listed.get(job.id);
        if (snapshot) {
          if (compareJobState(job, snapshot) > 0) listed.set(job.id, job);
        } else if (!previous.has(job)) {
          // Only keep unlisted jobs that arrived during this request.
          added.push(job);
        }
      }
      const merged = [...listed.values()];
      // Insert oldest first so opaque IDs retain their existing relative order.
      for (const job of added.reverse()) insertJob(merged, job);
      jobs.value = merged.slice(0, MAX_JOBS);
      jobsError.value = '';
    } catch (failure) {
      if (request === jobsRequest) jobsError.value = errorMessage(failure);
    }
  }

  async function reviewSpec(spec: PackageSpecInput): Promise<void> {
    const request = ++reviewRequest;
    review.value = { ...closedReview(), open: true, loading: true, spec };
    try {
      const preview = await client.call<unknown>('plugins.packages.inspect', { spec });
      if (!isPackagePreview(preview)) throw new Error('Invalid package preview response.');
      if (request !== reviewRequest) return;
      review.value = { ...review.value, loading: false, preview };
    } catch (failure) {
      if (request !== reviewRequest) return;
      review.value = { ...review.value, loading: false, error: installFailure(failure) };
    }
  }

  async function confirmReview(policy?: UpdatePolicy): Promise<JobSnapshot | null> {
    const { spec, preview, mode } = review.value;
    if (!spec || !preview || review.value.submitting) return null;
    review.value = { ...review.value, submitting: true, error: null };
    try {
      const result =
        mode === 'update'
          ? await client.call<{ job: JobSnapshot }>('plugins.packages.update', {
              pluginId: preview.id,
              version: preview.version,
              consentToken: preview.consentToken,
            })
          : await client.call<{ job: JobSnapshot }>('plugins.packages.install', {
              spec,
              consentToken: preview.consentToken,
              ...(policy ? { policy } : {}),
            });
      upsertJob(result.job);
      review.value = closedReview();
      return result.job;
    } catch (failure) {
      review.value = { ...review.value, submitting: false, error: installFailure(failure) };
      return null;
    }
  }

  function closeReview(): void {
    reviewRequest += 1;
    review.value = closedReview();
  }

  async function updatePlugin(pluginId: string, version?: string): Promise<void> {
    try {
      const result = await client.call<{ job: JobSnapshot }>('plugins.packages.update', {
        pluginId,
        ...(version ? { version } : {}),
      });
      pendingUpdates.set(result.job.id, { pluginId, version });
      upsertJob(result.job);
    } catch (failure) {
      updatesError.value = installFailure(failure).message;
    }
  }

  async function updateAll(): Promise<void> {
    if (checkingUpdates.value) return;
    for (const entry of updates.value?.updates ?? []) {
      if (entry.latest && !entry.pinned && entry.latestStatus === 'approved') await updatePlugin(entry.id, entry.latest);
    }
  }

  async function rollback(pluginId: string, version?: string): Promise<void> {
    try {
      const result = await client.call<{ job: JobSnapshot }>('plugins.packages.rollback', {
        pluginId,
        ...(version ? { version } : {}),
      });
      upsertJob(result.job);
    } catch (failure) {
      versionsError.value = { ...versionsError.value, [pluginId]: installFailure(failure).message };
    }
  }

  async function cancelJob(jobId: string): Promise<void> {
    try {
      await client.call('plugins.jobs.cancel', { jobId });
    } catch (failure) {
      updatesError.value = errorMessage(failure);
    }
  }

  async function loadVersions(pluginId: string): Promise<void> {
    const request = (versionRequests.get(pluginId) ?? 0) + 1;
    versionRequests.set(pluginId, request);
    const previous = versions.value[pluginId];
    if (previous) versions.value = { ...versions.value, [pluginId]: { ...previous, available: previous.available.map((entry) => ({ ...entry, liveStatus:'unknown' })) } };
    try {
      const result = await client.call<Partial<PluginVersions>>('plugins.packages.versions', { pluginId });
      if (versionRequests.get(pluginId) !== request) return;
      // Normalize at the boundary: a partial host response must not leave
      // consumers reading `.length` of a missing list.
      const normalized: PluginVersions = {
        ...result,
        id: result.id ?? pluginId,
        retained: Array.isArray(result.retained) ? result.retained : [],
        available: Array.isArray(result.available) ? result.available : [],
      };
      versions.value = { ...versions.value, [pluginId]: normalized };
      const rest = { ...versionsError.value };
      delete rest[pluginId];
      versionsError.value = rest;
    } catch (failure) {
      if (versionRequests.get(pluginId) !== request) return;
      versionsError.value = { ...versionsError.value, [pluginId]: installFailure(failure).message };
    }
  }

  async function setPolicy(pluginId: string, patch: Partial<UpdatePolicy>): Promise<void> {
    const request = receiptsRequest;
    try {
      const result = await client.call<{ receipt: InstallReceipt }>('plugins.packages.policy', {
        pluginId,
        ...patch,
      });
      // A policy response can describe the previous installation. Policy writes
      // do not advance updatedAt, so reconcile overlapping reads at the host.
      if (request !== receiptsRequest) return loadReceipts();
      receipts.value = { ...receipts.value, [pluginId]: result.receipt };
    } catch (failure) {
      versionsError.value = { ...versionsError.value, [pluginId]: installFailure(failure).message };
    }
  }

  return {
    ...registry,
    jobs,
    jobsError,
    activeJobs,
    receipts,
    receiptsError,
    updates,
    updateCount,
    checkingUpdates,
    updatesError,
    versions,
    versionsError,
    review,
    initialize,
    loadReceipts,
    loadJobs,
    loadUpdates,
    checkUpdates,
    reviewSpec,
    confirmReview,
    closeReview,
    updatePlugin,
    updateAll,
    rollback,
    cancelJob,
    loadVersions,
    setPolicy,
  };
});
