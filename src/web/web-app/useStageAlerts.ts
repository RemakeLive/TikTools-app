import { computed, onScopeDispose, ref, watch, type Ref } from 'vue';
import type { LiveEvent } from '@remakelive/ttl-live-events/types';
import type { WebLiveEvent } from './api/live-client.ts';
import type { Locale } from '@/shared/i18n/supported-locales.ts';
import { alertCopy } from '@demo/alerts/copy.ts';
import { defaultAlerts } from '@demo/alerts/settings.ts';
import { appearance } from './stage-appearance.ts';
import { createStageFeed, stageSignal, triggers, type StageSignal, type Trigger } from './stage-live.ts';

export function useStageAlerts(
  locale: Ref<Locale>,
  connected: Ref<boolean>,
  publish: (message: StageSignal, abort: AbortSignal) => Promise<void>,
  failed: () => void,
) {
  const trigger = ref<Trigger>('gift');
  const settings = ref(defaultAlerts(locale.value));
  const listening = ref(false);
  const preview = computed(() => stageSignal(settings.value, trigger.value));
  const choices = computed(() => triggers.map(value => ({ value, label: alertCopy[locale.value][value] })));
  const message = computed({
    get: () => settings.value[trigger.value].message,
    set: (value: string) => { settings.value[trigger.value].message = value; },
  });
  const variables = computed(() => ({
    gift: ['{name}', '{gift}'], follow: ['{name}'], chat: ['{name}', '{message}'],
  })[trigger.value]);

  function show(value?: StageSignal, play = value?.kind === 'alert') {
    const frame = document.querySelector<HTMLIFrameElement>('iframe[data-plugin-frame]');
    frame?.contentWindow?.postMessage({
      type: 'stage-alerts:preview', play, text: value?.text, signal: value?.signal, style: appearance(settings.value, value?.signal),
    }, '*');
  }

  let feed: ReturnType<typeof createStageFeed> | undefined;
  let next: StageSignal | undefined;
  let active: AbortController | undefined;
  let timer: number | undefined;
  function stop() {
    active?.abort();
    active = undefined;
    window.clearTimeout(timer);
    timer = undefined;
    next = undefined;
  }

  // One scene at a time. Coalesce bursts to the latest waiting alert instead
  // of queuing stale chat. A failed delivery is never retried automatically.
  async function deliver(value: StageSignal) {
    const controller = new AbortController();
    active = controller;
    try {
      await publish(value, controller.signal);
      if (controller.signal.aborted) return;
      show(value);
      timer = window.setTimeout(() => {
        active = undefined;
        const queued = next;
        next = undefined;
        if (queued) void deliver(queued);
      }, settings.value[value.signal].seconds * 1000);
    } catch {
      if (controller.signal.aborted) return;
      listening.value = false;
      failed();
    }
  }

  function observe(room: string, event: LiveEvent | WebLiveEvent) {
    if (!connected.value) return;
    feed ??= createStageFeed(signal => {
      if (!listening.value) return;
      const value = stageSignal(settings.value, trigger.value, signal);
      if (!value) return;
      if (active) next = value;
      else void deliver(value);
    });
    feed.push(room, event);
  }

  function reset() {
    listening.value = false;
    feed?.close();
    feed = undefined;
    trigger.value = 'gift';
    settings.value = defaultAlerts(locale.value);
  }

  watch(listening, enabled => { if (!enabled) stop(); }, { flush: 'sync' });
  watch([trigger, message, connected], () => { listening.value = false; }, { flush: 'sync' });
  watch(preview, value => show(value));
  onScopeDispose(reset);
  return { settings, trigger, choices, message, variables, listening, preview, show, observe, reset };
}
