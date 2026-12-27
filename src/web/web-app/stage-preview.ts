import { h, render } from 'vue';
import { defaults, fromAction } from '@tiktools/stage-alerts';
import AlertCard from '@demo/alerts/AlertCard.vue';
import styles from '@demo/alerts/card.css?inline';
import { normalizeLocale } from '@/shared/i18n/supported-locales.ts';

const locale = normalizeLocale(new URLSearchParams(location.hash.slice(1)).get('locale')) ?? 'en';
document.documentElement.lang = locale;
const sheet = document.createElement('style');
sheet.textContent = styles;
document.head.append(sheet);

// Only the embedding parent can change the local preview preference.
window.addEventListener('message', event => {
  if (parent === window || event.source !== parent || event.data?.type !== 'stage-alerts:motion') return;
  document.documentElement.toggleAttribute('data-reduced-motion', event.data.reduced === true);
});

/** The sandbox and the independent browser source mount the same reviewed card. */
export function stagePreview(node: HTMLElement, text: string, kind: unknown = 'gift'): () => void {
  const settings = defaults();
  const alert = fromAction(settings, {
    document: settings.document, kind, eventId: crypto.randomUUID(), text, durationMs: 5000,
  });
  if (!alert) return () => undefined;
  const still = document.documentElement.hasAttribute('data-reduced-motion');
  render(h(AlertCard, { alert, locale, still }), node);
  const hide = () => render(null, node);
  const timer = window.setTimeout(hide, alert.durationMs);
  return () => {
    clearTimeout(timer);
    hide();
  };
}
