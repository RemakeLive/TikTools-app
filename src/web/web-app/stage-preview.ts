import { alertStyles, createDisplay } from '@tiktools/stage-alerts/visual';
import { fromAction } from '@tiktools/stage-alerts';
import { appearance, previewSettings } from './stage-appearance.ts';
import { alertCopy } from '@demo/alerts/copy.ts';
import { normalizeLocale } from '@/shared/i18n/supported-locales.ts';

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

/** The sandbox and the independent browser source mount the same reviewed card. */
export function stagePreview(node: HTMLElement, text: string, kind: unknown = 'gift', style?: unknown): () => void {
  const settings = previewSettings(kind, style);
  if (!settings) return () => undefined;
  const rule = appearance(settings, kind);
  if (!rule) return () => undefined;
  const alert = fromAction(settings, {
    document: settings.document, kind, eventId: crypto.randomUUID(), text, durationMs: rule.seconds * 1000,
  });
  if (!alert) return () => undefined;
  const still = document.documentElement.hasAttribute('data-reduced-motion');
  const display = createDisplay(node);
  display.show(alert, alertCopy[locale][alert.kind], still);
  const timer = window.setTimeout(display.clear, alert.durationMs);
  return () => {
    clearTimeout(timer);
    display.clear();
  };
}
