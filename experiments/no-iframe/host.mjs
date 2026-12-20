const container = document.querySelector('#plugin');
const status = document.querySelector('#status');
const tags = new Set(['section', 'h1', 'nav', 'button', 'div', 'label', 'input', 'output', 'p']);
const attributes = new Set(['id', 'for', 'min', 'max', 'value', 'hidden', 'aria-label', 'aria-pressed']);
const records = new WeakMap();
function reconcile(parent, children) {
  const old = new Map([...parent.childNodes].map(el => [records.get(el), el]));
  for (let i = 0; i < children.length; i++) {
    const child = children[i];
    let el = old.get(child.id);
    if (child.tag === '#text' || child.tag === '#comment') {
      el ??= child.tag === '#text' ? document.createTextNode('') : document.createComment('');
      if (el.data !== child.text) el.data = child.text;
    } else {
      if (!tags.has(child.tag)) throw new Error('Unsupported preview element');
      el ??= document.createElement(child.tag);
      if (el.localName !== child.tag) throw new Error('Preview node identity changed');
      if (child.tag === 'input') el.type = 'range';
      for (const [key, value] of Object.entries(child.attrs)) {
        if (!attributes.has(key)) continue;
        if (key === 'hidden') el.hidden = Boolean(value);
        else if (key === 'value' && child.tag === 'input') {
          if (el.value !== String(value)) el.value = String(value);
        } else el.setAttribute(key, String(value));
      }
      el.onclick = child.events.includes('click') ? () => dispatch({ id: child.id, event: 'click' }) : null;
      el.oninput = child.events.includes('input') && child.tag === 'input'
        ? () => dispatch({ id: child.id, event: 'input', value: Number(el.value) }) : null;
      if (child.children.length) reconcile(el, child.children);
      else if (el.textContent !== child.text) el.textContent = child.text;
    }
    records.set(el, child.id);
    if (parent.childNodes[i] !== el) parent.insertBefore(el, parent.childNodes[i] ?? null);
    old.delete(child.id);
  }
  for (const el of old.values()) el.remove();
}
let pending = Promise.resolve();
function dispatch(message) {
  pending = pending.then(async () => {
    const response = await fetch('/event', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(message) });
    if (!response.ok) throw new Error('Preview process unavailable');
    reconcile(container, (await response.json()).children);
  }).catch(error => { status.textContent = error.message; });
}
dispatch({});
