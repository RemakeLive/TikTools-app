import * as Vue from './vue.mjs';
import * as std from 'std';
import Panel from './panel.mjs';

let next = 0;
function node(tag, text = '') { return { id: ++next, tag, text, props: {}, children: [], parent: null }; }
function remove(child) {
  if (!child.parent) return;
  const list = child.parent.children;
  list.splice(list.indexOf(child), 1);
  child.parent = null;
}
const renderer = Vue.createRenderer({
  createElement: node,
  createText: (text) => node('#text', text),
  createComment: (text) => node('#comment', text),
  setText: (child, text) => { child.text = text; },
  setElementText: (child, text) => { child.children = []; child.text = text; },
  parentNode: (child) => child.parent,
  nextSibling: (child) => child.parent?.children[child.parent.children.indexOf(child) + 1] ?? null,
  remove,
  insert(child, parent, anchor = null) {
    remove(child);
    child.parent = parent;
    if (anchor) parent.children.splice(parent.children.indexOf(anchor), 0, child);
    else parent.children.push(child);
  },
  patchProp(child, key, _previous, value) {
    if (value == null) delete child.props[key];
    else child.props[key] = value;
  },
});
const root = node('root');
renderer.createApp(Panel).mount(root);
const listeners = new Map();
const attributes = new Set(['id', 'for', 'type', 'min', 'max', 'value', 'hidden', 'aria-label', 'aria-pressed']);
function snapshot({ id, tag, text, props, children }) {
  const attrs = {};
  const events = [];
  for (const [key, value] of Object.entries(props)) {
    if (attributes.has(key)) attrs[key] = value;
    else if ((key === 'onClick' || key === 'onInput') && typeof value === 'function') {
      const event = key.slice(2).toLowerCase();
      events.push(event);
      listeners.set(`${id}:${event}`, value);
    }
  }
  return { id, tag, text, attrs, events, children: children.map(snapshot) };
}
for (let line; (line = std.in.getline()) !== null;) {
  const msg = JSON.parse(line);
  if (msg.event === 'click' || msg.event === 'input') {
    const handler = listeners.get(`${msg.id}:${msg.event}`);
    if (handler) handler({ target: { value: msg.value } });
    await Vue.nextTick();
  }
  listeners.clear();
  std.out.puts(JSON.stringify(snapshot(root)) + '\n');
  std.out.flush();
}
