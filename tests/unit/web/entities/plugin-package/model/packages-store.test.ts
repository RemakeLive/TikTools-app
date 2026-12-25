import { flushPromises } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import type { RpcParams } from '@/shared/api/control-client.ts';
import { ControlCallError } from '@/shared/api/control-client.ts';
import { createFakeControlClient, createStoreHarness } from '@/shared/lib/testing/fake-control-client.ts';
import type { JobSnapshot } from '@/entities/plugin-package/api/package-types.ts';
import { usePackagesStore } from '@/entities/plugin-package/model/packages-store.ts';
import { PLUGIN_ID, RPC } from '@tests/shared/index.ts';
import { packagePreview } from '@tests/unit/support/package-preview.ts';
import { propertyOf } from '@tests/unit/support/json.ts';

function harness(handler: (method: string, params: RpcParams | undefined) => unknown) {
  const { client, calls, emitTopic, emitGap } = createFakeControlClient(handler);
  const stores = createStoreHarness(client);
  const store = stores.use(() => usePackagesStore());
  return { store, calls, emitTopic, emitGap };
}

function job(overrides: Partial<JobSnapshot>): JobSnapshot {
  return { id: 'job-1', kind: 'update', pluginId: PLUGIN_ID.acmeTts, stage: 'queued', status: 'queued', createdAt: 1, updatedAt: 1, ...overrides };
}

const preview = packagePreview();

describe('packages store', () => {
  it('retains package data on failure and clears each error on recovery', async () => {
    const receipt = { id: PLUGIN_ID.acmeTts, version: '1.0.0' };
    let offline = false;
    const { store } = harness(() => {
      if (offline) throw new Error('offline');
      return { receipts: [receipt], jobs: [job({})] };
    });
    await Promise.all([store.loadReceipts(), store.loadJobs()]);
    offline = true;
    await Promise.all([store.loadReceipts(), store.loadJobs()]);
    expect(store.receipts[receipt.id]).toEqual(receipt);
    expect(store.jobs).toEqual([job({})]);
    expect(store.receiptsError).toBe('offline');
    expect(store.jobsError).toBe('offline');

    offline = false;
    await store.loadJobs();
    expect(store.jobsError).toBe('');
    expect(store.receiptsError).toBe('offline');
    await store.loadReceipts();
    expect(store.receiptsError).toBe('');
  });

  it.each([0, 3])('reconciles missed completions on reconnect or gap (lost %i)', async (lost) => {
    let offline = false;
    let current = job({ status: 'running', stage: 'activate' });
    const { store, emitGap, calls } = harness((method) => {
      if (offline) throw new Error('offline');
      if (method === 'plugins.jobs.list') return { jobs: [current] };
      const version = current.status === 'succeeded' ? '2.0.0' : '1.0.0';
      return { receipts: [{ id: PLUGIN_ID.acmeTts, version }], updates: [] };
    });
    await store.initialize();
    offline = true;
    await store.loadJobs();
    expect(store.activeJobs).toEqual([current]);
    expect(store.jobsError).toBe('offline');

    offline = false;
    current = job({ status: 'succeeded', stage: 'done' });
    emitGap(lost);
    await flushPromises();
    expect(store.activeJobs).toEqual([]);
    expect(store.jobs).toEqual([current]);
    expect(store.jobsError).toBe('');
    expect(store.receipts[PLUGIN_ID.acmeTts]?.version).toBe('2.0.0');
    store.$dispose();
    const count = calls.length;
    emitGap(lost);
    expect(calls).toHaveLength(count);
  });

  it.each([true, false])('reconciles an older policy reply when a reinstall read is pending: %s', async (pending) => {
    const policy = Promise.withResolvers<unknown>();
    const refresh = Promise.withResolvers<unknown>();
    const old = { id: PLUGIN_ID.acmeTts, version: '1.0.0', updatedAt: 1, policy: { pinned: true } };
    const installed = { ...old, version: '2.0.0', policy: { pinned: false } };
    let reads = 0;
    const { store, emitTopic } = harness((method) => {
      if (method === 'plugins.packages.policy') return policy.promise;
      if (method !== 'plugins.packages.receipts') return { jobs: [], updates: [] };
      reads += 1;
      if (reads === 1) return { receipts: [{ ...old, policy: { pinned: false } }] };
      if (reads === 2) return refresh.promise;
      return { receipts: [installed] };
    });
    await store.initialize();
    const saving = store.setPolicy(old.id, old.policy);
    emitTopic('plugin.job', { job: job({ status: 'succeeded', stage: 'done' }) });
    if (!pending) {
      refresh.resolve({ receipts: [installed] });
      await flushPromises();
    }
    policy.resolve({ receipt: old });
    await flushPromises();
    refresh.resolve({ receipts: [installed] });
    await saving;
    await flushPromises();
    expect(store.receipts[old.id]).toEqual(installed);
  });

  it('keeps job notifications and policy changes while loading unrelated history', async () => {
    const pending = Promise.withResolvers<unknown>();
    const receipt = { id: PLUGIN_ID.acmeTts, policy: { pinned: true } };
    const { store, emitTopic } = harness((method) => {
      if (method === 'plugins.packages.policy') return { receipt };
      if (method === RPC.pluginsUpdatesList) return { updates: [] };
      return pending.promise;
    });
    const loading = store.initialize();
    const running = job({ status: 'running' });
    const other = job({ id: 'other-job' });
    emitTopic('plugin.job', { job: running });
    await store.setPolicy(receipt.id, receipt.policy);
    pending.resolve({ jobs: [job({}), other], receipts: [{ id: receipt.id }, { id: PLUGIN_ID.repoGame }] });
    await loading;
    expect(store.jobs).toEqual([running, other]);
    expect(store.receipts[receipt.id]).toEqual(receipt);
    expect(store.receipts[PLUGIN_ID.repoGame]).toBeDefined();
  });

  it.each([2, 3])('keeps completion at time %i over a delayed running notification at time 2', async (updatedAt) => {
    const pending = Promise.withResolvers<unknown>();
    const { store, emitTopic } = harness((method) => {
      if (method === 'plugins.jobs.list') return pending.promise;
      return { receipts: [], updates: [] };
    });
    const loading = store.initialize();
    const running = job({ updatedAt: 2, status: 'running', stage: 'download' });
    const completed = job({ updatedAt, status: 'succeeded', stage: 'done' });
    const newer = job({ id: 'newer', createdAt: 2, updatedAt: 2 });
    emitTopic('plugin.job', { job: running });
    pending.resolve({ jobs: [newer, completed] });
    await loading;
    expect(store.jobs).toEqual([newer, completed]);
    emitTopic('plugin.job', { job: running });
    expect(store.jobs).toEqual([newer, completed]);
    expect(store.activeJobs).toEqual([newer]);
  });

  it('preserves later progress and stages within one installer clock tick', async () => {
    const pending = Promise.withResolvers<unknown>();
    const { store, emitTopic } = harness((method) => {
      if (method === 'plugins.jobs.list') return pending.promise;
      return { receipts: [], updates: [] };
    });
    const loading = store.initialize();
    const download = job({ status: 'running', stage: 'download', progress: { done: 25 } });
    const verify = job({ status: 'running', stage: 'verify' });
    emitTopic('plugin.job', { job: download });
    pending.resolve({ jobs: [{ ...download, progress: { done: 10 } }] });
    await loading;
    expect(store.jobs).toEqual([download]);
    emitTopic('plugin.job', { job: verify });
    emitTopic('plugin.job', { job: download });
    expect(store.jobs).toEqual([verify]);
    const failed = job({ status: 'failed', stage: 'verify' });
    emitTopic('plugin.job', { job: failed });
    emitTopic('plugin.job', { job: verify });
    expect(store.jobs).toEqual([failed]);
  });

  it('orders same-second installer events by creation sequence even when the older event arrives last', async () => {
    const { store, emitTopic } = harness(() => ({ jobs: [], receipts: [], updates: [] }));
    await store.initialize();
    const newer = job({ id: 'job-1-10' });
    const older = job({ id: 'job-1-9' });
    emitTopic('plugin.job', { job: newer });
    emitTopic('plugin.job', { job: older });
    expect(store.jobs).toEqual([newer, older]);
  });

  it('keeps the newest 50 jobs when a delayed same-second event races the host list', async () => {
    const pending = Promise.withResolvers<unknown>();
    const { store, emitTopic } = harness((method) => {
      if (method === 'plugins.jobs.list') return pending.promise;
      return { receipts: [], updates: [] };
    });
    const loading = store.initialize();
    const listed = Array.from({ length: 50 }, (_, index) => job({ id: 'job-1-' + (51 - index) }));
    emitTopic('plugin.job', { job: job({ id: 'job-1-1' }) });
    pending.resolve({ jobs: listed });
    await loading;
    expect(store.jobs).toEqual(listed);

    const latest = job({ id: 'job-1-52' });
    emitTopic('plugin.job', { job: latest });
    emitTopic('plugin.job', { job: job({ id: 'job-1-2' }) });
    expect(store.jobs).toEqual([latest, ...listed.slice(0, -1)]);
  });

  it('preserves host order for opaque IDs and IDs whose timestamp disagrees with creation time', async () => {
    const jobs = [job({ id: 'other-1-2' }), job({ id: 'job-9-7' }), job({ id: 'job-9-8' })];
    const { store, emitTopic } = harness(() => ({ jobs, receipts: [], updates: [] }));
    await store.initialize();
    const updated = job({ id: 'job-9-8', status: 'running', stage: 'verify' });
    emitTopic('plugin.job', { job: updated });
    expect(store.jobs).toEqual([jobs[0], jobs[1], updated]);
  });

  it('ignores older list requests that settle after a later refresh', async () => {
    const pending = Promise.withResolvers<unknown>();
    let stale = true;
    const { store } = harness(() => stale ? pending.promise : { receipts: [], jobs: [] });
    const first = Promise.all([store.loadReceipts(), store.loadJobs()]);
    stale = false;
    await Promise.all([store.loadReceipts(), store.loadJobs()]);
    pending.resolve({ receipts: [{ id: PLUGIN_ID.acmeTts }], jobs: [job({})] });
    await first;
    expect(store.jobs).toEqual([]);
    expect(store.receipts).toEqual({});
  });

  it('updates only releases with a currently verified Cloud status', async () => {
    const { store, calls } = harness((method) => {
      if (method === RPC.pluginsUpdatesList) return { checkedAt: 1, updates: [
        { id:'allowed', latest:'2.0.0', latestStatus:'approved' },
        { id:'revoked', latest:'2.0.0', latestStatus:'key-revoked' },
        { id:'unknown', latest:'2.0.0' },
      ] };
      if (method === RPC.pluginsPackagesUpdate) return { job: job({}) };
      return { receipts: [], jobs: [] };
    });
    await store.initialize();
    await store.updateAll();
    expect(calls.filter((call) => call.method === RPC.pluginsPackagesUpdate).map((call) => call.params)).toEqual([
      { pluginId:'allowed', version:'2.0.0' },
    ]);
  });

  it('invalidates old approvals while refreshing and ignores late results', async () => {
    let calls = 0;
    let releaseOld!: (value: unknown) => void;
    const { store } = harness((method) => {
      if (method !== 'registry.package') return {};
      calls += 1;
      if (calls === 1) return { registry:'official', document:{ id:PLUGIN_ID.acmeTts, name:'Acme', releases:[] }, liveStatuses:{ '1.0.0':'approved' } };
      if (calls === 2) return new Promise((resolve) => { releaseOld = resolve; });
      throw new Error('offline');
    });
    await store.loadRemotePackage('official', PLUGIN_ID.acmeTts);
    expect(store.remotePackages['official/acme.tts']?.liveStatuses?.['1.0.0']).toBe('approved');
    const old = store.loadRemotePackage('official', PLUGIN_ID.acmeTts);
    expect(store.remotePackages['official/acme.tts']?.liveStatuses).toEqual({});
    await store.loadRemotePackage('official', PLUGIN_ID.acmeTts);
    releaseOld({ registry:'official', document:{ id:PLUGIN_ID.acmeTts, name:'Acme', releases:[] }, liveStatuses:{ '1.0.0':'approved' } });
    await old;
    expect(store.remotePackages['official/acme.tts']?.liveStatuses).toEqual({});
    expect(store.remoteErrors['official/acme.tts']).toBe('offline');
  });

  it('keeps update actions disabled after a failed current-status refresh', async () => {
    const { store, calls } = harness((method) => {
      if (method === RPC.pluginsUpdatesList) return { checkedAt: 1, updates: [{ id:PLUGIN_ID.acmeTts, latest:'2.0.0', latestStatus:'approved' }] };
      if (method === 'plugins.updates.check') throw new Error('offline');
      return { receipts: [], jobs: [] };
    });
    await store.initialize();
    await store.checkUpdates();
    expect(store.updates?.updates[0]?.latestStatus).toBe('unknown');
    await store.updateAll();
    expect(calls.some((call) => call.method === RPC.pluginsPackagesUpdate)).toBe(false);
  });

  it('keeps an old list from superseding a newer update check', async () => {
    let finishList!: (value: unknown) => void;
    let finishCheck!: (value: unknown) => void;
    const { store } = harness((method) => {
      if (method === RPC.pluginsUpdatesList) return new Promise((resolve) => { finishList = resolve; });
      if (method === 'plugins.updates.check') return new Promise((resolve) => { finishCheck = resolve; });
      return { receipts: [], jobs: [] };
    });
    const initializing = store.initialize();
    const checking = store.checkUpdates();
    // A second initialization while the check is pending must not supersede it.
    await store.initialize();
    expect(store.checkingUpdates).toBe(true);
    finishCheck({ checkedAt: 2, updates: [{ id:'fresh', latest:'2.0.0', latestStatus:'approved' }] });
    await checking;
    finishList({ checkedAt: 1, updates: [{ id:'stale', latest:'1.0.0', latestStatus:'approved' }] });
    await initializing;
    expect(store.checkingUpdates).toBe(false);
    expect(store.updates?.updates.map((entry) => entry.id)).toEqual(['fresh']);
  });

  it('does not start a second update check or discard the first result', async () => {
    let finishCheck!: (value: unknown) => void;
    const { store, calls } = harness((method) => {
      if (method === 'plugins.updates.check') return new Promise((resolve) => { finishCheck = resolve; });
      return { receipts: [], jobs: [], updates: [], checkedAt: 0 };
    });
    await store.initialize();
    const first = store.checkUpdates();
    expect(store.checkingUpdates).toBe(true);
    await store.checkUpdates();
    expect(calls.filter((call) => call.method === 'plugins.updates.check')).toHaveLength(1);
    expect(store.checkingUpdates).toBe(true);
    finishCheck({ checkedAt: 2, updates: [{ id:'fresh', latest:'2.0.0', latestStatus:'approved' }] });
    await first;
    expect(store.checkingUpdates).toBe(false);
    expect(store.updates?.updates.map((entry) => entry.id)).toEqual(['fresh']);
    expect(store.updatesError).toBe('');
  });

  it('reloads current updates for notifications with equal or earlier timestamps', async () => {
    let lists = 0;
    let finishFirst!: (value: unknown) => void;
    let finishSecond!: (value: unknown) => void;
    const report = (checkedAt: number, latestStatus: string) => ({ checkedAt, updates: [{ id:PLUGIN_ID.acmeTts, latest:'2.0.0', latestStatus }] });
    const { store, emitTopic } = harness((method) => {
      if (method === RPC.pluginsUpdatesList) {
        lists += 1;
        if (lists === 1) return report(10, 'approved');
        return new Promise((resolve) => {
          if (lists === 2) finishFirst = resolve;
          else finishSecond = resolve;
        });
      }
      return { receipts: [], jobs: [] };
    });
    await store.initialize();
    emitTopic('plugin.updates', { report: report(10, 'approved') });
    expect(store.updates?.updates[0]?.latestStatus).toBe('unknown');
    emitTopic('plugin.updates', { report: report(9, 'approved') });
    expect(lists).toBe(3);
    finishSecond(report(9, 'yanked'));
    await flushPromises();
    expect(store.updates?.updates[0]?.latestStatus).toBe('yanked');
    finishFirst(report(10, 'approved'));
    await flushPromises();
    expect(store.updates?.updates[0]?.latestStatus).toBe('yanked');
  });

  it('keeps an active check authoritative when an older notification arrives', async () => {
    let finishCheck!: (value: unknown) => void;
    let current = 'approved';
    const report = (latestStatus: string) => ({ checkedAt: 1, updates: [{ id:PLUGIN_ID.acmeTts, latest:'2.0.0', latestStatus }] });
    const { store, emitTopic, calls } = harness((method) => {
      if (method === RPC.pluginsUpdatesList) return report(current);
      if (method === 'plugins.updates.check') return new Promise((resolve) => { finishCheck = resolve; });
      return { receipts: [], jobs: [] };
    });
    await store.initialize();
    const checking = store.checkUpdates();
    emitTopic('plugin.updates', { report: report('approved') });
    expect(calls.filter((call) => call.method === RPC.pluginsUpdatesList)).toHaveLength(1);
    expect(store.updates?.updates[0]?.latestStatus).toBe('unknown');
    current = 'yanked';
    finishCheck(report('yanked'));
    await checking;
    await flushPromises();
    expect(calls.filter((call) => call.method === RPC.pluginsUpdatesList)).toHaveLength(2);
    expect(store.updates?.updates[0]?.latestStatus).toBe('yanked');
  });

  it('reloads an event received while another window makes the check busy', async () => {
    let failCheck!: (reason: Error) => void;
    let current = 'approved';
    const report = (latestStatus: string) => ({ checkedAt: 1, updates: [{ id:PLUGIN_ID.acmeTts, latest:'2.0.0', latestStatus }] });
    const { store, emitTopic, calls } = harness((method) => {
      if (method === RPC.pluginsUpdatesList) return report(current);
      if (method === 'plugins.updates.check') return new Promise((_resolve, reject) => { failCheck = reject; });
      return { receipts: [], jobs: [] };
    });
    await store.initialize();
    const checking = store.checkUpdates();
    current = 'yanked';
    emitTopic('plugin.updates', { report: report('yanked') });
    failCheck(new Error('another update check is in progress'));
    await checking;
    await flushPromises();
    expect(calls.filter((call) => call.method === RPC.pluginsUpdatesList)).toHaveLength(2);
    expect(store.updates?.updates[0]?.latestStatus).toBe('yanked');
    expect(store.checkingUpdates).toBe(false);
  });

  it('normalizes partial version responses to empty lists', async () => {
    const { store } = harness((method) => (method === 'plugins.packages.versions' ? { installed: '1.0.0' } : {}));
    await store.loadVersions(PLUGIN_ID.acmeTts);
    expect(store.versions[PLUGIN_ID.acmeTts]).toMatchObject({ id: PLUGIN_ID.acmeTts, installed: '1.0.0', retained: [], available: [] });
  });

  it('keeps only the latest review when inspections overlap', async () => {
    let resolveFirst!: (value: unknown) => void;
    const { store } = harness((method, params) => {
      if (method !== RPC.pluginsPackagesInspect) return {};
      if (propertyOf(propertyOf(params, 'spec'), 'path') === 'first') return new Promise((resolve) => (resolveFirst = resolve));
      return { ...preview, name: 'Second' };
    });
    void store.reviewSpec({ kind: 'file', path: 'first' });
    await store.reviewSpec({ kind: 'file', path: 'second' });
    resolveFirst({ ...preview, name: 'First' });
    await flushPromises();
    expect(store.review.preview?.name).toBe('Second');
  });

  it('reports typed inspection failures in the review', async () => {
    const { store } = harness(() => {
      throw new ControlCallError('install_failed', 'no build', { code: 'incompatible', message: 'no build' });
    });
    await store.reviewSpec({ kind: 'spec', spec: PLUGIN_ID.acmeTts });
    expect(store.review.error?.code).toBe('incompatible');
    expect(store.review.loading).toBe(false);
  });

  it('opens a review when an automatic update needs consent', async () => {
    const { store, emitTopic, calls } = harness((method) => {
      if (method === RPC.pluginsPackagesUpdate) return { job: job({}) };
      return { receipts: [], jobs: [], updates: [], checkedAt: 0 };
    });
    await store.initialize();
    await store.updatePlugin(PLUGIN_ID.acmeTts, '1.1.0');
    emitTopic('plugin.job', {
      job: job({ status: 'failed', error: { code: 'consent-required', message: 'review', details: preview } }),
    });
    expect(store.review.open).toBe(true);
    expect(store.review.mode).toBe('update');
    await store.confirmReview();
    expect(calls.filter((call) => call.method === RPC.pluginsPackagesUpdate).at(-1)?.params).toEqual({
      pluginId: PLUGIN_ID.acmeTts,
      version: '1.1.0',
      consentToken: 'token-2',
    });
  });

  it('refreshes receipts and drops the update entry after a successful job', async () => {
    const { store, emitTopic, calls } = harness((method) => {
      if (method === RPC.pluginsUpdatesList) {
        return { updates: [{ id: PLUGIN_ID.acmeTts, latest: '1.1.0', current: '1.0.0', latestStatus: 'approved' }], checkedAt: 1 };
      }
      return { receipts: [], jobs: [] };
    });
    await store.initialize();
    expect(store.updateCount).toBe(1);
    emitTopic('plugin.job', { job: job({ status: 'succeeded', stage: 'done' }) });
    await flushPromises();
    expect(store.updateCount).toBe(0);
    expect(calls.filter((call) => call.method === 'plugins.packages.receipts')).toHaveLength(2);
    expect(store.activeJobs).toHaveLength(0);
  });
});
