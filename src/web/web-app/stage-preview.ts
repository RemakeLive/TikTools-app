import { alertStyles, createDisplay } from '@tiktools/stage-alerts/visual';
import { fromAction, playStage, type StyledAlert } from '@tiktools/stage-alerts';
import { appearance, previewSettings } from './stage-appearance.ts';
import { alertCopy } from '@demo/alerts/copy.ts';
import { normalizeLocale } from '@/shared/i18n/supported-locales.ts';
import { h, render } from 'vue';
import { isPlainRecord } from '@/shared/api/control-wire.ts';
import './caption-output.generated.css';

const locale = normalizeLocale(new URLSearchParams(location.hash.slice(1)).get('locale')) ?? 'en';
document.documentElement.lang = locale;
const sheet = document.createElement('style');
sheet.textContent = alertStyles;
document.head.append(sheet);

// Only the embedding parent can change the local preview preference.
window.addEventListener('message', event => {
  if (parent === window || event.source !== parent || event.data?.type !== 'stage-alerts:motion') return;
  document.documentElement.toggleAttribute('data-reduced-motion', event.data.reduced === true);
});

function prepare(text: string, kind: unknown, style: unknown) {
  const settings = previewSettings(kind, style);
  if (!settings) return;
  const rule = appearance(settings, kind);
  if (!rule) return;
  return fromAction(settings, {
    document: settings.document, kind, eventId: crypto.randomUUID(), text, durationMs: rule.seconds * 1000,
  });
}

/** Share one Stage display per player so edits reuse its Vue root and WebGL context. */
export function createStagePreview(node: HTMLElement) {
  const display = createDisplay(node);
  let stopCaption: (() => void) | undefined;
  let timer: number | undefined;
  function clear() {
    clearTimeout(timer);
    stopCaption?.();
    stopCaption = undefined;
    display.clear();
  }
  function show(text: string, kind: unknown = 'gift', style?: unknown, onEnd?: () => void) {
    const alert = prepare(text, kind, style);
    if (!alert) return clear();
    play(alert, isPlainRecord(style) && style.caption === true, onEnd);
  }
  function play(alert: StyledAlert, caption: boolean, onEnd?: () => void) {
    clearTimeout(timer);
    // An editable draft stays still until the next edit. Test and LIVE alerts expire.
    const still = !onEnd || document.documentElement.hasAttribute('data-reduced-motion');
    stopCaption?.();
    stopCaption = undefined;
    const label = alertCopy[locale][alert.kind];
    if (caption) {
      // Vue text children keep pasted HTML and live message content inert.
      if (!node.firstElementChild?.hasAttribute('data-caption')) display.clear();
      render(h('article', { 'data-caption': alert.kind, 'data-accent': alert.accent }, [
        h('span', label), h('strong', alert.text),
      ]), node);
      const card = node.querySelector('article');
      if (card) stopCaption = playStage(card, alert, still);
    } else {
      display.show(alert, label, still);
    }
    if (onEnd) timer = window.setTimeout(onEnd, alert.durationMs);
  }
  return { show, play, clear };
}
