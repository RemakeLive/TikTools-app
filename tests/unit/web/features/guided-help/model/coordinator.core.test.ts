import { expect, it, vi } from 'vitest';
import { flushPromises } from '@vue/test-utils';
import { ref } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';
import { createTourCoordinator, MAX_GUIDE_WAIT_MS } from '@/features/guided-help/model/coordinator.ts';
import { guideAction } from '@/features/guided-help/model/guide-vocabulary.ts';
import { registerGuideActions } from '@/features/guided-help/model/guide-actions.ts';
import { readTourProgress, writeTourProgress } from '@/features/guided-help/model/progress.ts';
import { tourRegistry } from '@/features/guided-help/model/registry.ts';
import { rectList } from '@tests/unit/support/dom.ts';
import { mountGuideTargets } from '../support/dom.ts';
import { defined } from '@tests/shared/index.ts';
import { driverFixture, own, setup, useCoordinatorHooks } from '../support/coordinator-harness.ts';

useCoordinatorHooks();

const pointsTour = tourRegistry.points;
const pointsTargets = pointsTour.steps.map(step => step.target);
const pointsIds = pointsTour.steps.map(step => step.id);
const leaderboardIndex = pointsIds.indexOf('leaderboard');

function pointsProgress() {
  return readTourProgress(sessionStorage, pointsTour.id, pointsTour.version, pointsIds);
}


function stepElement(step: ReturnType<ReturnType<typeof driverFixture>['steps']>[number]): Element | undefined {
  const element = step?.element;
  if (element instanceof Element) return element;
  if (typeof element === 'function') return element();
  return undefined;
}

it('is lazy, restores focus, and records dismissal without completing the guide', async () => {
  const test = setup();
  const root = mountGuideTargets('points', pointsTargets);
  const trigger = document.createElement('button');
  root.append(trigger);
  expect(test.loadDriver).not.toHaveBeenCalled();
  const session = test.coordinator.startTour('points', { trigger });
  expect(await session.ready).toBe(true);
  test.close();
  expect(await session.done).toBe('dismissed');
  expect(document.activeElement).toBe(trigger);
  expect(pointsProgress()).toEqual({ version: pointsTour.version, stepId: 'rules', status: 'dismissed' });
});

it('finishing the guide does not complete an unverified task; reactive host state does', async () => {
  const test = setup();
  mountGuideTargets('points', pointsTargets);
  const session = test.coordinator.startTour('points');
  await session.ready;
  for (let index = 1; index < pointsTargets.length; index++) {
    test.next();
    await flushPromises();
    expect(session.active).toBe(true);
  }
  test.done();
  expect(await session.done).toBe('dismissed');
  expect(pointsProgress()?.status).toBe('dismissed');
  const state = ref<Record<string, boolean>>({});
  const task = test.coordinator.startTour('points', { taskState: () => state.value });
  await task.ready;
  state.value = { 'points.reviewed': true };
  await flushPromises();
  expect(await task.done).toBe('task-completed');
  expect(pointsProgress()?.status).toBe('completed');
});

it('cannot mark progress complete through the session API without verified task state', async () => {
  const test = setup();
  mountGuideTargets('points', ['points-rules']);
  const session = test.coordinator.startTour('points');
  await session.ready;
  session.stop('completed');
  expect(await session.done).toBe('dismissed');
  expect(pointsProgress()?.status).toBe('dismissed');
});

it('does not treat the Done button or a failing host-state reader as task success', async () => {
  const test = setup();
  mountGuideTargets('points', pointsTargets);
  const session = test.coordinator.startTour('points', { taskState: () => { throw new Error('host not ready'); } });
  await session.ready;
  for (let index = 1; index < pointsTargets.length; index++) {
    test.next();
    await flushPromises();
  }
  test.done();
  expect(await session.done).toBe('dismissed');
  expect(pointsProgress()?.status).toBe('dismissed');
});

it('completes an informational walkthrough when its final step finishes without inventing host state', async () => {
  const test = setup();
  const targets = tourRegistry.analytics.steps.map((step) => step.target);
  mountGuideTargets('analytics', targets);
  expect(tourRegistry.analytics.task).toBeUndefined();
  const session = test.coordinator.startTour('analytics');
  await flushPromises();
  expect(await session.ready).toBe(true);
  for (let index = 1; index < targets.length; index++) {
    test.next();
    await flushPromises();
  }
  test.done();
  expect(await session.done).toBe('completed');
  const ids = tourRegistry.analytics.steps.map(step => step.id);
  expect(readTourProgress(sessionStorage, 'analytics', tourRegistry.analytics.version, ids)?.status).toBe('completed');
});

it('does not let the session API complete an informational walkthrough before its final step', async () => {
  const test = setup();
  mountGuideTargets('settings', tourRegistry.settings.steps.map((step) => step.target));
  const session = test.coordinator.startTour('settings');
  await flushPromises();
  expect(await session.ready).toBe(true);
  session.stop('completed');
  expect(await session.done).toBe('dismissed');
  const ids = tourRegistry.settings.steps.map(step => step.id);
  expect(readTourProgress(sessionStorage, 'settings', tourRegistry.settings.version, ids)?.status).toBe('dismissed');
});

it('resumes stable step IDs and ignores progress from another version or malformed storage', async () => {
  const test = setup();
  mountGuideTargets('points', pointsTargets);
  writeTourProgress(sessionStorage, 'points', { version: pointsTour.version, stepId: 'leaderboard', status: 'dismissed' });
  const session = test.coordinator.startTour('points');
  await session.ready;
  expect(test.engine.drive).toHaveBeenLastCalledWith(leaderboardIndex);
  session.stop();

  const otherVersion = pointsTour.version + 1;
  expect(readTourProgress(sessionStorage, 'points', otherVersion, pointsIds)).toBeUndefined();
  const storageKey = `tiktools.guide.tour.points.v${otherVersion}`;
  sessionStorage.setItem(storageKey, JSON.stringify({ version: otherVersion, stepId: 'outside', status: 'completed' }));
  expect(readTourProgress(sessionStorage, 'points', otherVersion, pointsIds)).toBeUndefined();
  sessionStorage.setItem(storageKey, 'broken JSON');
  expect(readTourProgress(sessionStorage, 'points', otherVersion, pointsIds)).toBeUndefined();
});

it('waits for a route target but terminates and removes timers at the configured bound', async () => {
  vi.useFakeTimers();
  const test = setup();
  const session = test.coordinator.startTour('connection', { waitMs: 40 });
  await vi.advanceTimersByTimeAsync(40);
  expect(await session.ready).toBe(false);
  expect(await session.done).toBe('unavailable');
  expect(test.loadDriver).not.toHaveBeenCalled();
  expect(vi.getTimerCount()).toBe(0);
  mountGuideTargets('connections', ['connection-platforms', 'connection-form']);
  await Promise.resolve();
  expect(test.driver).not.toHaveBeenCalled();
});

it('accepts a late target inside the bound and caps excessive waits', async () => {
  vi.useFakeTimers();
  const test = setup();
  const session = test.coordinator.startTour('connection', { waitMs: 40 });
  await vi.advanceTimersByTimeAsync(10);
  mountGuideTargets('connections', ['connection-platforms', 'connection-form']);
  await vi.advanceTimersByTimeAsync(0);
  expect(await session.ready).toBe(true);
  session.stop();
  const missing = test.coordinator.startTour('diagnostics', { waitMs: 1e9 });
  await vi.advanceTimersByTimeAsync(MAX_GUIDE_WAIT_MS);
  expect(await missing.done).toBe('unavailable');
  expect(vi.getTimerCount()).toBe(0);
});

it('cleans up a pending target wait on navigation, with no late restart', async () => {
  const test = setup();
  const router = createRouter({
    history: createMemoryHistory(),
    routes: ['/points', '/connections'].map((path) => ({ path, component: { template: '<div />' } })),
  });
  await router.push('/points');
  const session = test.coordinator.startTour('points', { router });
  await Promise.resolve();
  await router.push('/connections');
  expect(await session.done).toBe('navigation');
  mountGuideTargets('points', ['points-rules']);
  await Promise.resolve();
  expect(test.driver).not.toHaveBeenCalled();
});

it('navigates once to its declared route and destroys an active guide on leaving it', async () => {
  const test = setup();
  mountGuideTargets('points', ['points-rules']);
  const router = createRouter({
    history: createMemoryHistory(),
    routes: ['/points', '/connections'].map((path) => ({ path, component: { template: '<div />' } })),
  });
  await router.push('/connections');
  const session = test.coordinator.startTour('points', { router });
  expect(await session.ready).toBe(true);
  expect(router.currentRoute.value.path).toBe('/points');
  await router.push('/connections');
  expect(await session.done).toBe('navigation');
  expect(test.engine.destroy).toHaveBeenCalledTimes(1);
});

it('keeps an existing desktop diagnostics panel in place without navigating to the mobile page', async () => {
  const test = setup();
  const root = mountGuideTargets('diagnostics', tourRegistry.diagnostics.steps.map(step => step.target));
  const router = createRouter({
    history: createMemoryHistory(),
    routes: ['/debug', '/connections'].map((path) => ({ path, component: { template: '<div />' } })),
  });
  await router.push('/connections');
  const push = vi.spyOn(router, 'push');
  const session = test.coordinator.startTour('diagnostics', { router, scope: root, taskState: { 'diagnostics.inspected': true } });
  expect(await session.ready).toBe(true);
  expect(router.currentRoute.value.path).toBe('/connections');
  expect(push).not.toHaveBeenCalled();
  for (let index = 1; index < tourRegistry.diagnostics.steps.length; index++) {
    test.next();
    await flushPromises();
  }
  test.done();
  expect(await session.done).toBe('completed');
});

it('bounds navigation and lazy import waits and cancels a superseded load', async () => {
  vi.useFakeTimers();
  const fixture = driverFixture();
  let release!: (value: { driver: typeof fixture.driver }) => void;
  const coordinator = own(createTourCoordinator({ loadDriver: () => new Promise((resolve) => { release = resolve; }) }));
  mountGuideTargets('points', ['points-rules']);
  const pending = coordinator.startTour('points', { waitMs: 20 });
  await vi.advanceTimersByTimeAsync(0);
  coordinator.dispose();
  expect(await pending.done).toBe('disposed');
  release({ driver: fixture.driver });
  await vi.advanceTimersByTimeAsync(0);
  expect(fixture.driver).not.toHaveBeenCalled();
  expect(vi.getTimerCount()).toBe(0);
  const timedOut = coordinator.startTour('points', { waitMs: 20 });
  await vi.advanceTimersByTimeAsync(20);
  expect(await timedOut.done).toBe('unavailable');
});

it('releases its navigation deadline when a route guard never settles', async () => {
  vi.useFakeTimers();
  const test = setup();
  const router = createRouter({
    history: createMemoryHistory(),
    routes: ['/points', '/connections'].map((path) => ({ path, component: { template: '<div />' } })),
  });
  await router.push('/connections');
  const removeGuard = router.beforeEach((to) => to.path === '/points' ? new Promise<boolean>(() => {}) : true);
  const session = test.coordinator.startTour('points', { router, waitMs: 30 });
  await vi.advanceTimersByTimeAsync(30);
  expect(await session.done).toBe('unavailable');
  expect(await session.ready).toBe(false);
  expect(vi.getTimerCount()).toBe(0);
  expect(test.loadDriver).not.toHaveBeenCalled();
  removeGuard();
});

it('keeps targets in its workspace and explicitly skips hidden/denied later steps', async () => {
  vi.useFakeTimers();
  const test = setup();
  const foreign = mountGuideTargets('plugins', ['plugins-search']);
  const root = mountGuideTargets('plugins', ['plugin-catalog', 'plugins-search', 'plugins-install']);
  defined(root.querySelector('[data-guide="plugins-search"]')).setAttribute('hidden', '');
  const session = test.coordinator.startTour('plugin', { scope: root, capabilities: { supports: () => false }, waitMs: 10 });
  await vi.advanceTimersByTimeAsync(0);
  await session.ready;
  expect(stepElement(defined(test.steps()[0]))).toBe(root.querySelector('[data-guide="plugin-catalog"]'));
  expect(test.config().allowedElements).toEqual([root]);
  expect(test.steps().some((step) => {
    const element = stepElement(step);
    return element instanceof Node && foreign.contains(element);
  })).toBe(false);
  test.next();
  await vi.advanceTimersByTimeAsync(50);
  expect(await session.done).toBe('dismissed');
  expect(test.engine.drive).toHaveBeenCalledTimes(1);
});

it('waits for visibility of each subsequent step, rather than checking only the first', async () => {
  vi.useFakeTimers();
  const test = setup();
  const root = mountGuideTargets('points', pointsTargets);
  const later = defined(root.querySelector<HTMLElement>('[data-guide="points-leaderboard"]'));
  later.style.display = 'none';
  const session = test.coordinator.startTour('points', { waitMs: 30 });
  await vi.advanceTimersByTimeAsync(0);
  expect(await session.ready).toBe(true);
  for (let index = 1; index < leaderboardIndex; index++) {
    test.next();
    await vi.advanceTimersByTimeAsync(0);
  }
  test.next();
  await vi.advanceTimersByTimeAsync(10);
  expect(test.engine.drive).toHaveBeenCalledTimes(leaderboardIndex);
  later.style.display = '';
  await vi.advanceTimersByTimeAsync(0);
  expect(test.engine.drive).toHaveBeenLastCalledWith(leaderboardIndex);
  expect(session.active).toBe(true);
});

it('cancels on a required later target deadline and removes all pending work', async () => {
  vi.useFakeTimers();
  const test = setup();
  mountGuideTargets('points', pointsTargets.filter(target => target !== 'points-leaderboard'));
  const session = test.coordinator.startTour('points', { waitMs: 20 });
  await vi.advanceTimersByTimeAsync(0);
  await session.ready;
  for (let index = 1; index < leaderboardIndex; index++) {
    test.next();
    await vi.advanceTimersByTimeAsync(0);
  }
  test.next();
  await vi.advanceTimersByTimeAsync(20);
  expect(await session.done).toBe('unavailable');
  expect(vi.getTimerCount()).toBe(0);
  expect(test.engine.drive).toHaveBeenCalledTimes(leaderboardIndex);
});

it('does not highlight zero-opacity ancestors or zero-area targets', async () => {
  vi.useFakeTimers();
  const test = setup();
  const root = mountGuideTargets('points', pointsTargets);
  root.style.opacity = '0';
  const invisible = test.coordinator.startTour('points', { waitMs: 10 });
  await vi.advanceTimersByTimeAsync(10);
  expect(await invisible.done).toBe('unavailable');
  expect(test.driver).not.toHaveBeenCalled();
  root.style.opacity = '1';
  const rules = defined(root.querySelector<HTMLElement>('[data-guide="points-rules"]'));
  vi.spyOn(rules, 'getClientRects').mockReturnValue(rectList(new DOMRect(0, 0, 0, 30)));
  const unlaidOut = test.coordinator.startTour('points', { waitMs: 10 });
  await vi.advanceTimersByTimeAsync(10);
  expect(await unlaidOut.done).toBe('unavailable');
  expect(test.driver).not.toHaveBeenCalled();
});

it('detects layout becoming visible without a DOM mutation and clears polling on disposal', async () => {
  vi.useFakeTimers();
  const test = setup();
  const root = mountGuideTargets('points', ['points-rules']);
  const rules = defined(root.querySelector<HTMLElement>('[data-guide="points-rules"]'));
  let laidOut = false;
  vi.spyOn(rules, 'getClientRects').mockImplementation(() => (laidOut ? rectList(new DOMRect(0, 0, 120, 30)) : rectList()));
  const session = test.coordinator.startTour('points', { waitMs: 200 });
  await vi.advanceTimersByTimeAsync(10);
  expect(test.driver).not.toHaveBeenCalled();
  laidOut = true;
  await vi.advanceTimersByTimeAsync(50);
  expect(await session.ready).toBe(true);
  session.stop();
  expect(vi.getTimerCount()).toBe(0);
});

it('skips an optional missing step after its own deadline, then highlights the next target', async () => {
  vi.useFakeTimers();
  const test = setup();
  mountGuideTargets('connections', ['connection-platforms', 'connection-form', 'connection-options', 'connection-plugins']);
  const session = test.coordinator.startTour('connection', { waitMs: 20 });
  await vi.advanceTimersByTimeAsync(0);
  await session.ready;
  test.next();
  await vi.advanceTimersByTimeAsync(0);
  test.next();
  await vi.advanceTimersByTimeAsync(0);
  test.next();
  await vi.advanceTimersByTimeAsync(20);
  expect(session.active).toBe(true);
  expect(test.engine.drive).toHaveBeenLastCalledWith(tourRegistry.connection.steps.findIndex(step => step.id === 'plugins'));
});

it('aborts a subsequent step wait when the user navigates away', async () => {
  vi.useFakeTimers();
  const test = setup();
  mountGuideTargets('points', ['points-rules']);
  const router = createRouter({
    history: createMemoryHistory(),
    routes: ['/points', '/connections'].map((path) => ({ path, component: { template: '<div />' } })),
  });
  await router.push('/points');
  const session = test.coordinator.startTour('points', { router, waitMs: 50 });
  await vi.advanceTimersByTimeAsync(0);
  await session.ready;
  test.next();
  await router.push('/connections');
  expect(await session.done).toBe('navigation');
  expect(vi.getTimerCount()).toBe(0);
  await vi.advanceTimersByTimeAsync(50);
  expect(test.engine.drive).toHaveBeenCalledTimes(1);
});

it('escapes untrusted display text and respects reduced motion without losing keyboard controls', async () => {
  const test = setup();
  const root = mountGuideTargets('inline', ['inline']);
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  const session = test.coordinator.startInlineGuide({
    id: 'inline',
    scope: root,
    steps: () => [
      { id: 'one', selector: '[data-guide="inline"]', title: '<img onerror="bad">', description: '<script>bad</script>&' },
    ],
  });
  await session.ready;
  expect(defined(test.steps()[0]).popover?.title).toBe('&lt;img onerror=&quot;bad&quot;&gt;');
  expect(defined(test.steps()[0]).popover?.description).toBe('&lt;script&gt;bad&lt;/script&gt;&amp;');
  expect(test.config().animate).toBe(false);
  expect(test.config().allowKeyboardControl).toBe(true);
  expect(test.config().showButtons).toEqual(['close']);
});

it('stops for a modal or removed workspace and never steals focus behind a modal', async () => {
  const test = setup();
  const root = mountGuideTargets('points', ['points-rules']);
  const trigger = document.createElement('button');
  root.append(trigger);
  const focus = vi.spyOn(trigger, 'focus');
  const session = test.coordinator.startTour('points', { trigger });
  await session.ready;
  const modal = document.createElement('dialog');
  modal.open = true;
  root.append(modal);
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(await session.done).toBe('dismissed');
  expect(focus).not.toHaveBeenCalled();
  modal.remove();
  const removed = test.coordinator.startTour('points');
  await removed.ready;
  root.remove();
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(await removed.done).toBe('unavailable');
});

it('replaces the previous guide and tolerates unavailable storage', async () => {
  const fixture = driverFixture();
  const coordinator = own(createTourCoordinator({ loadDriver: fixture.loadDriver, storage: () => { throw new Error('blocked'); } }));
  mountGuideTargets('points', ['points-rules']);
  const first = coordinator.startTour('points');
  await first.ready;
  const second = coordinator.startTour('points');
  expect(await first.done).toBe('replaced');
  expect(await second.ready).toBe(true);
  second.stop();
  expect(await second.done).toBe('dismissed');
});

it('presses the prepare trigger when an interaction-gated target is missing, instead of skipping the step', async () => {
  vi.useFakeTimers();
  const test = setup();
  const root = mountGuideTargets('automations', ['automation-profiles', 'automation-tab-events', 'automation-events', 'automation-runs']);
  const table = defined(root.querySelector('[data-guide="automation-events"]'));
  const body = document.createElement('tbody');
  const row = document.createElement('tr');
  body.append(row);
  table.append(body);
  const openEditor = vi.fn(() => {
    const editor = document.createElement('div');
    editor.dataset.guide = 'automation-editor';
    root.append(editor);
  });
  row.addEventListener('click', openEditor);
  const session = test.coordinator.startTour('automationEvents');
  await vi.advanceTimersByTimeAsync(0);
  expect(await session.ready).toBe(true);
  // profiles → eventsTab → events → editor: the editor only exists after opening a record.
  for (let index = 0; index < 3; index++) {
    test.next();
    await vi.advanceTimersByTimeAsync(700);
  }
  expect(openEditor).toHaveBeenCalledTimes(1);
  const driveCalls = test.drive.mock.calls.map((call) => call[0]);
  expect(driveCalls.at(-1)).toBe(3);
  expect(stepElement(defined(test.steps()[3]))).toBe(root.querySelector('[data-guide="automation-editor"]'));
  session.stop();
});


it('prefers a semantic editor operation and suppresses the selector fallback while that owner exists', async () => {
  vi.useFakeTimers();
  const test = setup();
  const root = mountGuideTargets('automations', ['automation-profiles', 'automation-tab-events', 'automation-events', 'automation-runs']);
  const table = defined(root.querySelector('[data-guide="automation-events"]'));
  const body = document.createElement('tbody');
  const row = document.createElement('tr');
  body.append(row);
  table.append(body);
  const fallbackOpen = vi.fn(() => {
    const wrong = document.createElement('div');
    wrong.dataset.guide = 'automation-editor';
    root.append(wrong);
  });
  row.addEventListener('click', fallbackOpen);
  const semanticOpen = vi.fn(() => {
    const editor = document.createElement('div');
    editor.dataset.guide = 'automation-editor';
    root.append(editor);
    return true;
  });
  const unregister = registerGuideActions('automations', { 'automation.openEvent': semanticOpen }, root);
  const session = test.coordinator.startTour('automationEvents');
  await vi.advanceTimersByTimeAsync(0);
  expect(await session.ready).toBe(true);
  for (let index = 0; index < 3; index++) {
    test.next();
    await vi.advanceTimersByTimeAsync(700);
  }
  expect(semanticOpen).toHaveBeenCalledTimes(1);
  expect(fallbackOpen).not.toHaveBeenCalled();
  expect(stepElement(defined(test.steps()[3]))).toBe(root.querySelector('[data-guide="automation-editor"]'));
  session.stop();
  unregister();
});

it('does not press the prepare trigger when the target already exists', async () => {
  vi.useFakeTimers();
  const test = setup();
  const root = mountGuideTargets('automations', tourRegistry.automationEvents.steps.map((step) => step.target));
  const table = defined(root.querySelector('[data-guide="automation-events"]'));
  const body = document.createElement('tbody');
  const row = document.createElement('tr');
  body.append(row);
  table.append(body);
  const openEditor = vi.fn();
  row.addEventListener('click', openEditor);
  const session = test.coordinator.startTour('automationEvents');
  await vi.advanceTimersByTimeAsync(0);
  expect(await session.ready).toBe(true);
  for (let index = 0; index < 3; index++) {
    test.next();
    await vi.advanceTimersByTimeAsync(100);
  }
  expect(openEditor).not.toHaveBeenCalled();
  session.stop();
});

it('backward navigation presses chained prepare triggers until the target returns', async () => {
  vi.useFakeTimers();
  const test = setup();
  const root = mountGuideTargets('automations', ['automation-profiles', 'automation-tab-events', 'automation-editor', 'automation-runs']);
  // Editor-open state: the library table is gone and the close button exists.
  const close = document.createElement('button');
  close.dataset.guide = 'automation-editor-close';
  root.append(close);
  const eventsTab = defined(root.querySelector('[data-guide="automation-tab-events"]'));
  const closeClick = vi.fn(() => {
    close.remove(); // closing the editor brings the library back, still missing the events table in this drill
  });
  close.addEventListener('click', closeClick);
  const tabClick = vi.fn(() => {
    const table = document.createElement('div');
    table.dataset.guide = 'automation-events';
    root.append(table);
  });
  eventsTab.addEventListener('click', tabClick);
  const session = test.coordinator.startTour('automationEvents');
  await vi.advanceTimersByTimeAsync(0);
  expect(await session.ready).toBe(true);
  // profiles → eventsTab: two chained presses needed (close editor, then the tab logic) before the events table exists.
  test.next();
  await vi.advanceTimersByTimeAsync(700);
  // eventsTab target exists already, drive to the events table step directly:
  test.next();
  await vi.advanceTimersByTimeAsync(700);
  await vi.advanceTimersByTimeAsync(2000);
  expect(closeClick).toHaveBeenCalled();
  expect(tabClick).toHaveBeenCalled();
  expect(stepElement(defined(test.steps()[2]))).toBe(root.querySelector('[data-guide="automation-events"]'));
  session.stop();
});

it('prepares a visible feed target when the step requires its semantic owner to close the inspector', async () => {
  const test = setup();
  const root = mountGuideTargets('feed', ['feed-view', 'feed-inspector']);
  const inspector = defined(root.querySelector('[data-guide="feed-inspector"]'));
  const close = vi.fn(() => {
    inspector.remove();
    return true;
  });
  const unregister = registerGuideActions('feed', { [guideAction.feed.closeInspector]: close }, root);
  try {
    const session = test.coordinator.startTour('feed', { scope: root });
    expect(await session.ready).toBe(true);
    expect(close).toHaveBeenCalledOnce();
    expect(stepElement(defined(test.steps()[0]))).toBe(root.querySelector('[data-guide="feed-view"]'));
    expect(inspector.isConnected).toBe(false);
    session.stop();
  } finally {
    unregister();
  }
});

it('prepares a target that appears after its route has mounted', async () => {
  const test = setup();
  const root = mountGuideTargets('feed', ['feed-view']);
  const view = defined(root.querySelector('[data-guide="feed-view"]'));
  view.remove();
  const prepare = vi.fn(() => true);
  const unregister = registerGuideActions('feed', { [guideAction.feed.closeInspector]: prepare }, root);
  try {
    const session = test.coordinator.startTour('feed', { scope: root });
    await flushPromises();
    root.append(view);
    expect(await session.ready).toBe(true);
    expect(prepare).toHaveBeenCalledOnce();
    session.stop();
  } finally {
    unregister();
  }
});

it('keeps the latest frame selection when a previous step is still waiting for its target', async () => {
  const test = setup();
  const onStep = vi.fn();
  mountGuideTargets('points', ['points-rules']);
  const session = test.coordinator.startTour('points', { demo: true, onStep });
  await session.ready;
  session.selectStep?.('values');
  session.selectStep?.('rules');
  await flushPromises();
  expect(onStep).toHaveBeenLastCalledWith('rules');
  expect(test.engine.drive).toHaveBeenLastCalledWith(0);
  session.stop();
  expect(pointsProgress()).toBeUndefined();
});

it('stops when the preparation owner blocks an already visible but unrelated editor', async () => {
  const test = setup();
  const scope = mountGuideTargets('feed', ['feed-view']);
  const unregister = registerGuideActions('feed', { [guideAction.feed.closeInspector]: () => 'blocked' }, scope);
  try {
    const session = test.coordinator.startTour('feed', { scope });
    expect(await session.done).toBe('unavailable');
    expect(test.engine.drive).not.toHaveBeenCalled();
  } finally {
    unregister();
  }
});
