import { expect, test, vi } from 'vitest';
import { startTour } from '@tiktools/plugin-ui/tour';
import { mountWithPlugins } from '@/shared/lib/testing/mount.ts';
import BaseTextField from '@/shared/ui/text-field/BaseTextField.vue';

import { createTourCoordinator } from '@/features/guided-help/model/coordinator.ts';
import { registerGuideActions } from '@/features/guided-help/model/guide-actions.ts';
import { guideTargetSelector } from '@/features/guided-help/model/guide-dom.ts';
import { guideAction, guideScope } from '@/features/guided-help/model/guide-vocabulary.ts';
import { tourRegistry } from '@/features/guided-help/model/registry.ts';
import { writeTourProgress } from '@/features/guided-help/model/progress.ts';
import { createTourDriver } from '@/features/guided-help/model/tour-driver.ts';
import type { GuidePause } from '@/features/guided-help/model/types.ts';
import { defined } from '@tests/shared/index.ts';
import { expectElement } from '@tests/unit/support/dom.ts';
import { own, useCoordinatorHooks } from '../support/coordinator-harness.ts';
import { mountGuideScope, mountGuideTargets } from '../support/dom.ts';

useCoordinatorHooks();

const pointsTargets = tourRegistry.points.steps.map(step => step.target);
const pointsStepCount = pointsTargets.length;

async function advanceToLeaderboard() {
  for (let step = 2; step <= pointsStepCount; step++) {
    expectElement(document, '.ui-tour-next', HTMLButtonElement).click();
    await vi.waitFor(() => expect(document.querySelector('.ui-tour-progress')?.textContent).toBe(`${step} of ${pointsStepCount}`));
  }
}


test.each(['native', 'aria'])('real guide pauses on a %s dialog, resumes its step, and replaces the active session', async (kind) => {
  // A guide's own modal popover must not count as an interruption.
  const pauses: Array<GuidePause | undefined> = [];
  const coordinator = own(createTourCoordinator({
    storage: () => sessionStorage,
    onPausedChange: (pause) => pauses.push(pause),
  }));
  const scope = mountGuideTargets('points', pointsTargets);
  const trigger = document.createElement('button');
  scope.append(trigger);
  trigger.focus();
  const session = coordinator.startTour('points', { scope, trigger, locale: 'en' });
  expect(await session.ready).toBe(true);

  await vi.waitFor(() => expect(document.querySelector('.ui-tour-progress')?.textContent).toBe(`1 of ${pointsStepCount}`));
  const popover = expectElement(document, '.ui-tour-popover.tiktools-guide', HTMLElement);
  expect(popover.getAttribute('aria-modal')).toBe('true');
  await advanceToLeaderboard();

  // An external dialog pauses the guide at the current step.
  const dialog = document.createElement(kind === 'native' ? 'dialog' : 'div');
  if (kind === 'native') dialog.setAttribute('open', '');
  else {
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('aria-modal', 'true');
  }
  const control = document.createElement('button');
  dialog.append(control);
  scope.append(dialog);
  control.focus();
  expect(await session.done).toBe('dismissed');
  if (kind === 'aria') expect(document.activeElement).toBe(control);
  expect(defined(pauses.at(-1))).toMatchObject({ id: 'points', stepId: 'leaderboard', cause: 'dialog' });
  dialog.remove();
  const resumed = defined(pauses.at(-1)).resume();
  expect(await resumed.ready).toBe(true);
  await vi.waitFor(() => expect(document.querySelector('.ui-tour-progress')?.textContent).toBe(`${pointsStepCount} of ${pointsStepCount}`));

  // Replacement clears the old pause and owns the sole overlay.
  const replacement = coordinator.startTour('points', { scope, locale: 'en' });
  expect(await resumed.done).toBe('replaced');
  expect(await replacement.ready).toBe(true);
  await vi.waitFor(() => expect(document.querySelector('.ui-tour-progress')?.textContent).toBe(`${pointsStepCount} of ${pointsStepCount}`));
  expect(pauses.at(-1)).toBeUndefined();
  expect(document.querySelectorAll('.ui-tour-overlay')).toHaveLength(1);
  expectElement(document, '.ui-tour-close', HTMLButtonElement).click();
  expect(await replacement.done).toBe('dismissed');
  expect(document.querySelector('.ui-tour-overlay')).toBeNull();
});

test('real driver hosts a dialog target and restores its focused invoker', async () => {
  const scope = mountGuideScope('dialog');
  const dialog = document.createElement('dialog');
  dialog.setAttribute('open', '');
  const invoker = document.createElement('button');
  const target = document.createElement('button');
  dialog.append(invoker, target);
  scope.append(dialog);
  invoker.focus();
  const driver = createTourDriver();
  try {
    driver.setSteps([{ element: target, popover: { title: 'Dialog', description: 'Body' } }]);
    driver.drive();
    await vi.waitFor(() => expect(dialog.querySelector('.ui-tour-popover')?.textContent).toContain('Dialog'));
    expect(dialog.querySelector('.ui-tour-overlay')).not.toBeNull();
    driver.destroy();
    expect(document.activeElement).toBe(invoker);
    expect(document.querySelector('.ui-tour-overlay')).toBeNull();
  } finally {
    driver.destroy();
  }
});

test('missing target recovery ignores keyboard navigation until the host moves the tour', async () => {
  vi.useFakeTimers();
  const scope = mountGuideTargets('points', ['points-leaderboard']);
  const target = expectElement(scope, 'button', HTMLButtonElement);
  const missing = vi.fn();
  const driver = createTourDriver({
    onElementMissing: () => {
      missing();
      return false;
    },
  });
  try {
    driver.setSteps([
      { element: guideTargetSelector('points-rules') },
      { element: target, popover: { title: 'Leaderboard', description: 'Body' } },
    ]);
    driver.drive();
    await vi.advanceTimersByTimeAsync(2100);
    expect(missing).toHaveBeenCalledOnce();
    expect(driver.isActive()).toBe(true);
    expect(driver.getActiveElement()).toBeUndefined();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    await vi.advanceTimersByTimeAsync(0);
    expect(driver.getActiveIndex()).toBe(0);
    expect(driver.getActiveElement()).toBeUndefined();
    driver.moveTo(1);
    await vi.advanceTimersByTimeAsync(0);
    expect(driver.getActiveIndex()).toBe(1);
    expect(driver.getActiveElement()).toBe(target);
  } finally {
    driver.destroy();
    vi.useRealTimers();
  }
});

test('wrapped text field focuses and completes only for the matching value', async () => {
  const scope = mountGuideScope('form');
  const wrapper = mountWithPlugins(BaseTextField, { attachTo: scope });
  const input = wrapper.get('input');
  const tour = startTour(
    [{ selector: () => wrapper.element, title: 'Name', body: 'Enter a name', completion: { type: 'input', value: 'Ada' } }],
    { next: 'Next', back: 'Back', done: 'Done', skip: 'Skip' },
    { injectStyles: false, animated: false, smoothScroll: false },
  );
  try {
    await vi.waitFor(() => expect(document.activeElement).toBe(input.element));
    await input.setValue('Grace');
    expect(tour.active()).toBe(true);
    await input.setValue('Ada');
    expect(await tour.finished).toBe(true);
    expect(wrapper.emitted('update:modelValue')).toEqual([['Grace'], ['Ada']]);
  } finally {
    tour.stop();
    wrapper.unmount();
  }
});

test('a hosting ARIA dialog permits the guide and restores its trigger, while another dialog interrupts', async () => {
  const pauses: Array<GuidePause | undefined> = [];
  const coordinator = own(createTourCoordinator({ storage: () => sessionStorage, onPausedChange: pause => pauses.push(pause) }));
  const scope = mountGuideTargets('points', pointsTargets);
  const host = document.createElement('div');
  host.setAttribute('role', 'dialog');
  host.setAttribute('aria-modal', 'true');
  host.append(...scope.querySelectorAll('button'));
  const trigger = document.createElement('button');
  host.prepend(trigger);
  scope.append(host);
  trigger.focus();
  const session = coordinator.startTour('points', { scope, trigger, locale: 'en' });
  expect(await session.ready).toBe(true);
  await vi.waitFor(() => expect(document.querySelector('.ui-tour-progress')?.textContent).toBe(`1 of ${pointsStepCount}`));
  expectElement(document, '.ui-tour-close', HTMLButtonElement).click();
  expect(await session.done).toBe('dismissed');
  expect(document.activeElement).toBe(trigger);

  const next = coordinator.startTour('points', { scope, trigger, locale: 'en' });
  expect(await next.ready).toBe(true);
  const external = document.createElement('dialog');
  external.setAttribute('open', '');
  scope.append(external);
  expect(await next.done).toBe('dismissed');
  expect(defined(pauses.at(-1))).toMatchObject({ id: 'points', stepId: 'rules', cause: 'dialog' });
});

test('a dialog opened during a failed backward move pauses the active step', async () => {
  const pauses: Array<GuidePause | undefined> = [];
  const coordinator = own(createTourCoordinator({ storage: () => sessionStorage, onPausedChange: pause => pauses.push(pause) }));
  const scope = mountGuideTargets('points', pointsTargets);
  const session = coordinator.startTour('points', { scope, locale: 'en', waitMs: 30 });
  expect(await session.ready).toBe(true);
  await vi.waitFor(() => expect(document.querySelector('.ui-tour-progress')?.textContent).toBe(`1 of ${pointsStepCount}`));
  await advanceToLeaderboard();

  expectElement(scope, guideTargetSelector('points-rule-actions'), HTMLButtonElement).remove();
  expectElement(document, '.ui-tour-back', HTMLButtonElement).click();
  const external = document.createElement('dialog');
  external.setAttribute('open', '');
  scope.append(external);
  expect(await session.done).toBe('dismissed');
  expect(defined(pauses.at(-1))).toMatchObject({ id: 'points', stepId: 'leaderboard', cause: 'dialog' });
});

test('backward movement prepares a visible target behind the hosting dialog', async () => {
  const scope = mountGuideTargets('automations', ['automation-events', 'automation-editor']);
  const editor = expectElement(scope, guideTargetSelector('automation-editor'), HTMLButtonElement);
  const host = document.createElement('div');
  host.setAttribute('role', 'dialog');
  host.setAttribute('aria-modal', 'true');
  host.append(editor);
  scope.append(host);
  const closeEditor = vi.fn(() => {
    host.remove();
    return true;
  });
  const unregister = registerGuideActions(guideScope.automations, { [guideAction.automation.selectEvents]: closeEditor }, scope);
  const coordinator = own(createTourCoordinator({ storage: () => sessionStorage }));
  writeTourProgress(sessionStorage, 'automationEvents', { version: 2, stepId: 'editor', status: 'in-progress' });
  const session = coordinator.startTour('automationEvents', { scope, locale: 'en', waitMs: 50 });
  try {
    expect(await session.ready).toBe(true);
    await vi.waitFor(() => expect(document.querySelector('.ui-tour-title')?.textContent).toBe('Edit one event at a time'));
    expectElement(document, '.ui-tour-back', HTMLButtonElement).click();
    await vi.waitFor(() => expect(document.querySelector('.ui-tour-title')?.textContent).toBe('Read the events table'));
    expect(closeEditor).toHaveBeenCalledOnce();
    expect(session.active).toBe(true);
  } finally {
    session.stop();
    unregister();
  }
});
