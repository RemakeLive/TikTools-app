import { nextTick } from 'vue';
import type { Router } from 'vue-router';
import { guideAction, guideScope } from '@/features/guided-help/model/guide-vocabulary.ts';
import { runGuideAction } from '@/features/guided-help/model/guide-actions.ts';
import type { DemoLocale } from '../scenarios.ts';
import { createShowcaseDirector, type ShowcaseDirector, type ShowcaseStage, type ShowcaseState } from './director.ts';
import { createShowcaseStage } from './stage.ts';
import { abortError, abortableSleep, prefersReducedMotion, waitForTarget } from './dom.ts';
import { showcaseSteps } from './script.ts';
import { demoRootData } from '../contract.ts';
import { watchShowcaseInteraction } from './interaction.ts';

export interface ShowcaseHandle extends ShowcaseDirector {
  readonly reducedMotion: boolean;
  readonly stage: ShowcaseStage;
}

export interface ShowcaseMountOptions {
  router: Router;
  stepEvent(signal: AbortSignal): Promise<void>;
  onCatalogReady?(signal: AbortSignal): Promise<void>;
  locale: DemoLocale;
  /** Recording mode plays once and flags the end on `<html data-showcase-done>`. */
  record: boolean;
  /** Speed-up factor; every wait and animation is divided by it. */
  pace: number;
  changed(state: ShowcaseState): void;
}

export function mountShowcase(options: ShowcaseMountOptions): ShowcaseHandle {
  const reducedMotion = prefersReducedMotion();
  const stage = createShowcaseStage({ locale: options.locale, reducedMotion, pace: options.pace });
  let scriptedRoute: { route: string; signal: AbortSignal; claimed: boolean } | undefined;
  const director = createShowcaseDirector(showcaseSteps, {
    stage,
    async navigate(route, signal) {
      if (signal.aborted) throw abortError();
      if (options.router.currentRoute.value.fullPath === route) return;
      // A dedicated marker allows only the intended router push, not unrelated
      // navigation while a guard or view is still loading.
      const navigation = { route, signal, claimed: false };
      scriptedRoute = navigation;
      try {
        await options.router.push(route);
        await nextTick();
        if (signal.aborted || options.router.currentRoute.value.fullPath !== route) throw abortError();
      } finally {
        if (scriptedRoute === navigation) scriptedRoute = undefined;
      }
    },
    async prepare(step, signal) {
      if (!window.matchMedia('(width < 700px)').matches) return;
      // The phone inspector is a sheet over the stream. Open it specifically
      // for the profile step and close it for the event-feed step.
      if (step.id !== 'feed' && step.id !== 'inspector') return;
      // The cached inspector can hide the stream, but the feed workspace is still rendered.
      const workspace = await waitForTarget('feed-workspace');
      if (!workspace || signal.aborted) return;
      const action = step.id === 'feed' ? guideAction.feed.closeInspector : guideAction.feed.openInspector;
      await runGuideAction(workspace, guideScope.feed, action, step.target);
      await nextTick();
    },
    async afterActions(step, signal) {
      if (step.id !== 'alerts' || !options.onCatalogReady) return;
      stage.clear();
      await options.onCatalogReady(signal);
    },
    target: (name) => waitForTarget(name),
    stepEvent: options.stepEvent,
    guide: (scope, action, target) => runGuideAction(document, scope, action, target),
    sleep: (ms, signal) => abortableSleep(ms / options.pace, signal),
    changed(state) {
      if (options.record && state.done) document.documentElement.dataset[demoRootData.showcaseDone] = 'true';
      options.changed(state);
    },
  }, { loop: !options.record, autoplay: !reducedMotion });
  const interrupt = () => {
    const navigation = scriptedRoute;
    scriptedRoute = undefined;
    director.interrupt();
    // Before the first guard, there is no normalized route object to cancel.
    // Replacing the current location invalidates that pending push immediately;
    // the visitor's subsequent navigation can then proceed independently.
    if (navigation && !navigation.claimed) void options.router.replace(options.router.currentRoute.value.fullPath).catch(() => undefined);
  };
  const stopInteraction = options.record ? () => {} : watchShowcaseInteraction(document, interrupt);
  // Remember the actual normalized route object so a cancelled scripted push
  // cannot finish loading after a visitor takes control.
  const pendingScripted = new WeakMap<object, AbortSignal>();
  const stopNavigation = options.router.beforeEach((to) => {
    if (scriptedRoute?.route === to.fullPath && !scriptedRoute.claimed) {
      scriptedRoute.claimed = true;
      if (scriptedRoute.signal.aborted) return false;
      pendingScripted.set(to, scriptedRoute.signal);
    } else if (!options.record) { scriptedRoute = undefined; director.interrupt(); }
  });
  const stopResolve = options.router.beforeResolve((to) => {
    if (pendingScripted.get(to)?.aborted) return false;
  });
  const dispose = director.dispose;
  return Object.assign(director, {
    reducedMotion,
    stage,
    dispose() { stopInteraction(); stopNavigation(); stopResolve(); dispose(); stage.dispose(); },
  });
}
