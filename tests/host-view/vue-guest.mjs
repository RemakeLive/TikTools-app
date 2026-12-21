// Conformance adapter for synchronous SFC setup/render. It executes the
// compiler's render function inside rquickjs, not in the host WebView.
import Panel from './panel.mjs';

export function mountPanel() {
  const render = Panel.setup({});
  const cache = [];
  const handlers = new Map();
  const escape = value => String(value).replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[c]);
  function snapshot(event) {
    if (event) {
      handlers.get(event.id + ':' + event.type)?.({ target: { value: event.value } });
    }
    handlers.clear();
    const listeners = [];
    const patches = [];
    function markup(vnode) {
      if (typeof vnode.type !== 'string') throw new Error('Expected a native Vue template element');
      const { type, props, children } = vnode;
      const id = props?.id;
      let attrs = '';
      for (const [name, value] of Object.entries(props ?? {})) {
        if (name === 'onInput' || name === 'onClick') {
          if (!id || typeof value !== 'function') throw new Error('Unsupported Vue listener');
          const event = name === 'onInput' ? 'input' : 'click';
          handlers.set(id + ':' + event, value);
          listeners.push({ id, event });
        } else if (typeof value === 'string') {
          attrs += ' ' + name + '="' + escape(value) + '"';
        }
      }
      if (type === 'input') return '<input' + attrs + '>';
      if (id && type === 'output') patches.push({ id, text: String(children ?? '') });
      const body = Array.isArray(children) ? children.map(markup).join('') : escape(children ?? '');
      return '<' + type + attrs + '>' + body + '</' + type + '>';
    }
    const html = markup(render({}, cache));
    return { ...(event ? {} : { html }), patches, listeners };
  }
  return snapshot;
}
globalThis.__tiktoolsCreatePanel = mountPanel;
