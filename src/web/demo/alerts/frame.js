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
  // The pinned editor's synchronous export handler validates the current
  // draft, including unsaved images. Firefox treats a nested blob download
  // as a frame navigation. Hand that one blob to the host before navigation,
  // leaving the pinned package and both script policies intact.
  document.addEventListener('click', event => {
    const button = event.target;
    if (!(button instanceof HTMLButtonElement) || button.id !== 'export') return;
    event.stopImmediatePropagation();
    event.preventDefault();
    if (!event.isTrusted || !button.onclick || button.disabled) return;
    const failed = () => { document.querySelector('output').textContent = 'Could not export the document.'; };
    if (!navigator.userActivation?.isActive) return failed();
    const original = URL.createObjectURL;
    const captured = {};
    let draft;
    try {
      URL.createObjectURL = blob => { draft = blob; throw captured; };
      button.onclick(event);
    } catch (error) {
      if (error !== captured) throw error;
    } finally {
      URL.createObjectURL = original;
    }
    if (!draft) return; // The editor already shows a draft validation error.
    if (!(draft instanceof Blob) || draft.type !== 'application/json' || draft.size > 65536) return failed();
    draft.text().then(scene => request('export', scene)).catch(failed);
  }, true);
  window.addEventListener('keydown', event => {
    if (event.key === 'Escape') port1.postMessage({ method: 'close' });
  });
  window.parent.postMessage('stage-ready', '*', [port2]);
})();
