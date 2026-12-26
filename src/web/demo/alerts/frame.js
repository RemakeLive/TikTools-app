// Minimal native transport for the released PluginBroker in an opaque frame.
// Only this document can use the private port. No control client is exposed.
(() => {
  const { port1, port2 } = new MessageChannel();
  const pending = new Map();
  const listeners = new Set();
  let sequence = 0;
  function request(method, scene) {
    return new Promise((resolve, reject) => {
      const id = ++sequence;
      pending.set(id, { resolve, reject });
      port1.postMessage({ method, id, scene });
    });
  }
  port1.onmessage = ({ data }) => {
    if (data.event) {
      for (const listener of listeners) listener('plugin.event', data.event);
      return;
    }
    const call = pending.get(data.id);
    pending.delete(data.id);
    if (data.ok) call?.resolve({ scene: data.scene });
    else call?.reject(new Error('Stage settings unavailable'));
  };
  window.tiktools = {
    settings: { get: () => request('get'), set: values => request('set', values.scene) },
    events: {
      subscribe(topics, listener) {
        if (topics.includes('plugin.event')) listeners.add(listener);
        return () => listeners.delete(listener);
      },
    },
    host: {}, actions: {}, options: {},
  };
  window.addEventListener('keydown', event => {
    if (event.key === 'Escape') port1.postMessage({ method: 'close' });
  });
  window.parent.postMessage('stage-ready', '*', [port2]);
})();
