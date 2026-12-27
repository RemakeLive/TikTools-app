import type { ShowcaseHandle } from './mount-showcase.ts';
import { abortableSleep, isAbortError } from './dom.ts';
import { watchShowcaseInteraction } from './interaction.ts';

// The optional landing tour runs only on the fictional, disconnected fixture.
// Each gesture revokes the current sequence before a delayed action can fire.
export function walkthrough(pace: number, handle: () => ShowcaseHandle | undefined, resume: () => void, finish: () => void) {
  let controller: AbortController | undefined;
  let idle: ReturnType<typeof setTimeout> | undefined;
  let enabled = false;
  function cancel() {
    clearTimeout(idle);
    controller?.abort();
    controller = undefined;
    handle()?.stage.clear();
  }
  function stop() {
    enabled = false;
    cancel();
  }
  function takeOver() {
    if (!enabled) return;
    cancel();
    idle = setTimeout(() => {
      if (enabled && !document.hidden) resume();
    }, 10000 / pace);
  }
  const unwatch = watchShowcaseInteraction(document, takeOver);
  function run(task: (signal: AbortSignal) => Promise<void>) {
    cancel();
    enabled = true;
    const current = new AbortController();
    controller = current;
    void task(current.signal).catch(error => {
      if (current !== controller || isAbortError(error)) return;
      finish();
      console.warn('Demo walkthrough stopped', error);
    });
  }
  function sleep(ms: number, signal: AbortSignal) {
    signal.throwIfAborted();
    return abortableSleep(ms / pace, signal);
  }
  async function point(selector: string, signal: AbortSignal, dwell: number, click = true) {
    const stage = handle()?.stage;
    if (!stage) throw new Error('Showcase unavailable');
    const deadline = performance.now() + 12000;
    for (;;) {
      signal.throwIfAborted();
      const target = document.querySelector<HTMLElement>(selector);
      if (target && target.getClientRects().length && !target.matches(':disabled')) {
        target.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
        await stage.pointAt(target);
        await sleep(dwell, signal);
        if (click) await stage.click();
        signal.throwIfAborted();
        if (target.isConnected && !target.matches(':disabled')) return target;
      }
      if (performance.now() >= deadline) throw new Error('Tour control unavailable: ' + selector);
      await sleep(120, signal);
    }
  }
  return {
    run, sleep, point, stop,
    get enabled() { return enabled; },
    dispose() { stop(); unwatch(); },
  };
}
