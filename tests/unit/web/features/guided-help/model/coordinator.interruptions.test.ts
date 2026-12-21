import { describe, expect, it, vi } from 'vitest';
import { flushPromises } from '@vue/test-utils';
import { createMemoryHistory, createRouter } from 'vue-router';
import type { GuidePause } from '@/features/guided-help/model/types.ts';
import { tourRegistry } from '@/features/guided-help/model/registry.ts';
import { tourCatalogs } from '@/features/guided-help/catalogs';
import { mountGuideTargets } from '../support/dom.ts';
import { defined } from '@tests/shared/index.ts';
import { driverFixture, own, setup, useCoordinatorHooks } from '../support/coordinator-harness.ts';
import { createTourCoordinator } from '@/features/guided-help/model/coordinator.ts';

useCoordinatorHooks();

const pointsTargets = tourRegistry.points.steps.map(step => step.target);
const feedTargets = tourRegistry.feed.steps.map(step => step.target);
const controlsIndex = tourRegistry.feed.steps.findIndex(step => step.id === 'controls');


describe('section changes and interruptions', () => {
  const popoverOf = (test: ReturnType<typeof setup>, index: number) => defined(test.steps()[index]?.popover);

  it('counts only the steps that apply and says how many were skipped', async () => {
    vi.useFakeTimers();
    const test = setup();
    // This feed has no stage, so that step is skipped.
    const root = mountGuideTargets('feed', feedTargets.filter(target => target !== 'feed-stage'));
    const session = test.coordinator.startTour('feed', { scope: root, locale: 'en' });
    await vi.advanceTimersByTimeAsync(0);
    expect(await session.ready).toBe(true);
    expect(popoverOf(test, 0).progressText).toBe(`1 of ${feedTargets.length}`);
    for (let step = 1; step < feedTargets.length - 1; step++) {
      test.next();
      await vi.advanceTimersByTimeAsync(700);
    }
    const applicable = feedTargets.length - 1;
    expect(test.drive.mock.calls.at(-1)?.[0]).toBe(controlsIndex);
    expect(popoverOf(test, controlsIndex).progressText).toBe(`${applicable} of ${applicable}`);
    expect(popoverOf(test, controlsIndex).description).toContain('Skipped 1 step(s)');
    session.stop();
  });

  it('announces the zone the guide moved to, forwards and back', async () => {
    const test = setup();
    const root = mountGuideTargets('feed', feedTargets);
    const session = test.coordinator.startTour('feed', { scope: root, locale: 'en' });
    await flushPromises();
    expect(await session.ready).toBe(true);
    expect(popoverOf(test, 0).description).not.toContain('tiktools-guide__note');
    test.next();
    await flushPromises();
    // feed-view is a list; feed-filters is a toolbar.
    expect(popoverOf(test, 1).description).toContain('Now in: Toolbar');
    const previous = test.config().onPrevClick;
    previous?.(undefined, defined(test.steps()[1]), { driver: test.engine, config: test.config(), state: {}, index: 1 });
    await flushPromises();
    expect(popoverOf(test, 0).description).toContain('Back to: List');
    session.stop();
  });

  it('pauses with a way back when the user navigates away, and resumes on the step it stopped at', async () => {
    const paused: Array<GuidePause | undefined> = [];
    const fixture = driverFixture();
    const coordinator = own(createTourCoordinator({
      loadDriver: fixture.loadDriver,
      storage: () => sessionStorage,
      onPausedChange: (pause) => paused.push(pause),
    }));
    mountGuideTargets('points', pointsTargets);
    const router = createRouter({
      history: createMemoryHistory(),
      routes: ['/points', '/connections'].map((path) => ({ path, component: { template: '<div />' } })),
    });
    const session = coordinator.startTour('points', { router, locale: 'en' });
    expect(await session.ready).toBe(true);
    for (let step = 1; step < pointsTargets.length; step++) {
      fixture.next();
      await flushPromises();
    }
    await router.push('/connections');
    expect(await session.done).toBe('navigation');
    const pause = defined(paused.at(-1));
    expect(pause).toMatchObject({ id: 'points', stepId: 'leaderboard', cause: 'navigation' });
    expect(pause.title).toBe(tourCatalogs.en.points.leaderboard.title);
    const resumed = pause.resume();
    expect(await resumed.ready).toBe(true);
    expect(router.currentRoute.value.path).toBe('/points');
    expect(fixture.drive.mock.calls.at(-1)?.[0]).toBe(pointsTargets.length - 1);
    // Starting the guide again clears the notice.
    expect(paused.at(-1)).toBeUndefined();
    resumed.stop();
  });

  it('pauses instead of silently closing when a dialog opens over the guide', async () => {
    const paused: Array<GuidePause | undefined> = [];
    const fixture = driverFixture();
    const coordinator = own(createTourCoordinator({
      loadDriver: fixture.loadDriver,
      storage: () => sessionStorage,
      onPausedChange: (pause) => paused.push(pause),
    }));
    mountGuideTargets('points', pointsTargets);
    const session = coordinator.startTour('points', { locale: 'en' });
    expect(await session.ready).toBe(true);
    const dialog = document.createElement('dialog');
    dialog.setAttribute('open', '');
    dialog.setAttribute('data-test-guide', '');
    document.body.append(dialog);
    expect(await session.done).toBe('dismissed');
    expect(paused.at(-1)).toMatchObject({ id: 'points', stepId: 'rules', cause: 'dialog' });
  });

  it('does not offer to resume when the user closes the guide', async () => {
    const paused: Array<GuidePause | undefined> = [];
    const fixture = driverFixture();
    const coordinator = own(createTourCoordinator({
      loadDriver: fixture.loadDriver,
      storage: () => sessionStorage,
      onPausedChange: (pause) => paused.push(pause),
    }));
    mountGuideTargets('points', pointsTargets);
    const session = coordinator.startTour('points', { locale: 'en' });
    expect(await session.ready).toBe(true);
    fixture.close();
    expect(await session.done).toBe('dismissed');
    expect(paused.filter((pause) => pause !== undefined)).toEqual([]);
  });
});
