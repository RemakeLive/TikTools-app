import { computed, shallowReactive, shallowRef } from 'vue';
import type { DesignField, DesignValue } from '@/shared/lib/design-props.ts';
import { createStylePreview, type DesignTarget } from './selection.ts';

interface Change {
  target: DesignTarget;
  key: DesignField | string;
  before?: DesignValue;
  after?: DesignValue;
}

export function useDesignHistory() {
  const styles = new Map<HTMLElement, NonNullable<ReturnType<typeof createStylePreview>>>();
  const drafts = shallowReactive(new Map<HTMLElement, Map<DesignField | string, DesignValue>>());
  const past = shallowRef<Change[]>([]);
  const future = shallowRef<Change[]>([]);
  const count = computed(() => [...drafts.values()].reduce((total, draft) => total + draft.size, 0));
  let typing = false;

  function finish() {
    typing = false;
  }

  function apply({ target: { element }, key }: Change, value?: DesignValue) {
    const next = new Map(drafts.get(element));
    if (value === undefined) next.delete(key);
    else next.set(key, value);
    if (typeof key !== 'string') key.preview(value);
    else {
      const rules = [...next].filter(([name]) => typeof name === 'string');
      const preview = styles.get(element) ?? createStylePreview(element);
      if (!preview) return;
      if (rules.length) {
        styles.set(element, preview);
        preview.style.cssText = '';
        for (const [name, draft] of rules) preview.style.setProperty(String(name), String(draft), 'important');
      } else {
        preview.dispose();
        styles.delete(element);
      }
    }
    if (next.size) drafts.set(element, next);
    else drafts.delete(element);
  }

  function edit(target: DesignTarget, key: Change['key'], value?: DesignValue) {
    const before = drafts.get(target.element)?.get(key);
    const after = typeof key !== 'string' && key.original() === value ? undefined : value;
    if (before === after) return;
    const change = { target, key, before, after };
    const last = past.value.at(-1);
    const continuous = typeof key !== 'string' && key.kind === 'text';
    if (typing && last?.key === key && last.target.element === target.element) {
      change.before = last.before;
      past.value = past.value.slice(0, -1);
    }
    if (change.before !== after) past.value = [...past.value.slice(-99), change];
    typing = continuous && change.before !== after;
    future.value = [];
    apply(change, after);
  }

  function travel(redo: boolean) {
    finish();
    const from = redo ? future : past;
    const to = redo ? past : future;
    const change = from.value.at(-1);
    if (!change) return;
    from.value = from.value.slice(0, -1);
    to.value = [...to.value, change];
    apply(change, redo ? change.after : change.before);
    return change.target;
  }

  function reset() {
    finish();
    for (const preview of styles.values()) preview.dispose();
    for (const draft of drafts.values()) {
      for (const key of draft.keys()) if (typeof key !== 'string') key.preview();
    }
    styles.clear();
    drafts.clear();
    past.value = [];
    future.value = [];
  }

  return { drafts, count, past, future, finish, edit, travel, reset };
}
