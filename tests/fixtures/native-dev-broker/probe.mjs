import { PluginBroker as HostedBroker } from './__tiktools/plugin-ui/broker.js';
import { PluginBroker as BundledBroker } from './bundled.mjs';
import { PluginBroker as LegacyBroker } from './__tiktools/broker.js';

async function check() {
  if (self.origin !== 'null') throw new Error('iframe lost its opaque origin');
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
    const settings = await Promise.all(brokers.map(broker => broker.getSettings()));
    const locales = await Promise.all(locale);
    if (!settings.every(snapshot => snapshot.preset === 'fixture')) {
      throw new Error('settings did not round trip');
    }
    if (!locales.every(values => values.join(',') === 'en,es')) {
      throw new Error('locale snapshot or live event missing');
    }
    parent.postMessage({ type: 'native-dev-probe-passed' }, '*');
  } finally {
    brokers.forEach(broker => broker.dispose());
  }
}

check().catch(error => parent.postMessage({ type: 'native-dev-probe-failed', error: error.message }, '*'));
