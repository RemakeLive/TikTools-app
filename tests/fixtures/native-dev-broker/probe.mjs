import { PluginBroker as HostedBroker } from './__tiktools/plugin-ui/broker.js';
import { PluginBroker as BundledBroker } from './bundled.mjs';
import { PluginBroker as LegacyBroker } from './__tiktools/broker.js';

async function check() {
  if (self.origin !== 'null') throw new Error('iframe lost its opaque origin');
  if (window.__tiktoolsOwnerIpc !== undefined) throw new Error('iframe can access the desktop owner sender');
  parent.postMessage({ phase: 'modules-loaded' }, '*');
  const bundledFirst = location.hash === '#bundled-first';
  const types = bundledFirst ? [BundledBroker, HostedBroker] : [HostedBroker, BundledBroker];
  const brokers = [...types, LegacyBroker].map(Type => new Type());
  try {
    const locale = brokers.map(broker => new Promise(resolve => {
      const values = [];
      broker.watchLocale(value => {
        values.push(value);
        if (values.length === 2) resolve(values);
      });
    }));
    const themes = brokers.map(broker => new Promise(resolve => {
      const values = [];
      broker.watchTheme(value => {
        values.push(value);
        if (values.length === 2) resolve(values);
      });
    }));
    const tours = brokers.map(broker => new Promise(resolve => broker.onTourStart(resolve)));
    const settings = await Promise.all(brokers.map(broker => broker.getSettings()));
    const locales = await Promise.all(locale);
    if (!(await Promise.all(themes)).every(values => values.join(',') === 'light,dark')) {
      throw new Error('theme snapshot or live event missing');
    }
    if (!(await Promise.all(tours)).every(id => id === 'fixture-guide')) {
      throw new Error('guide launch missing');
    }
    if (!settings.every(snapshot => snapshot.preset === 'fixture')) {
      throw new Error('settings did not round trip');
    }
    if (!locales.every(values => values.join(',') === 'en,es')) {
      throw new Error('locale snapshot or live event missing');
    }
  } finally {
    brokers.forEach(broker => broker.dispose());
  }
  // The frame's shared registry must release the host topic before success.
  parent.postMessage({ type: 'native-dev-probe-passed' }, '*');
}

// Diagnose descriptor load only after the ordinary broker path had its
// chance to import a cold module; a preflight would mask that behavior.
async function reportFailedRoundTrip() {
  const descriptor = await import(new URL('./__tiktools/native-dev-origin.js', location.href).href).catch(() => null);
  parent.postMessage({ phase: typeof descriptor?.default === 'string' ? 'descriptor-loaded' : 'descriptor-error' }, '*');
  parent.postMessage({ type: 'native-dev-probe-failed' }, '*');
}
const deadline = setTimeout(() => void reportFailedRoundTrip(), 12_000);
check().then(() => clearTimeout(deadline), () => {
  clearTimeout(deadline);
  void reportFailedRoundTrip();
});
