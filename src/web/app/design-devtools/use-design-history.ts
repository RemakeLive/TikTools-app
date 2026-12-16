import { computed, shallowReactive, shallowRef } from 'vue';
import type { DesignField, DesignValue } from '@/shared/lib/design-props.ts';
import { createStylePreview, type DesignTarget } from './selection.ts';

interface Change {
  key: DesignField | string;
  before?: DesignValue;
  after?: DesignValue;
}

interface HistoryEntry {
  target: DesignTarget;
  changes: Change[];
}

export function useDesignHistory() {
  const styles = new Map<HTMLElement, NonNullable<ReturnType<typeof createStylePreview>>>();
  const drafts = shallowReactive(new Map<HTMLElement, Map<DesignField | string, DesignValue>>());
  const past = shallowRef<HistoryEntry[]>([]);
  const future = shallowRef<HistoryEntry[]>([]);
  const count = computed(() => [...drafts.values()].reduce((total, draft) => total + draft.size, 0));
  let typing = false;

  function finish() {
    typing = false;
  }

  function apply({ target: { element }, changes }: HistoryEntry, side: 'before' | 'after') {
    const next = new Map(drafts.get(element));
    for (const change of changes) {
      const { key } = change;
      const value = change[side];
      if (value === undefined) next.delete(key);
      else next.set(key, value);
      if (typeof key !== 'string') key.preview(value);
    }
    if (changes.some(change => typeof change.key === 'string')) {
      const rules = [...next].filter(([name]) => typeof name === 'string');
      if (rules.length) {
        const preview = styles.get(element) ?? createStylePreview(element);
        if (!preview) return;
        styles.set(element, preview);
        preview.style.cssText = '';
        for (const [name, draft] of rules) preview.style.setProperty(String(name), String(draft), 'important');
      } else {
        styles.get(element)?.dispose();
        styles.delete(element);
      }
    }
    if (next.size) drafts.set(element, next);
    else drafts.delete(element);
  }

  function record(entry: HistoryEntry) {
    past.value = [...past.value.slice(-99), entry];
    future.value = [];
  }

  function edit(target: DesignTarget, key: Change['key'], value?: DesignValue) {
    const before = drafts.get(target.element)?.get(key);
    const after = typeof key !== 'string' && key.original() === value ? undefined : value;
    if (before === after) return;
    const change = { key, before, after };
    const last = past.value.at(-1);
    if (typing && last?.changes[0]?.key === key && last.target.element === target.element) {
      change.before = last.changes[0].before;
      past.value = past.value.slice(0, -1);
    }
    const entry = { target, changes: [change] };
    if (change.before !== after) record(entry);
    typing = typeof key !== 'string' && key.kind === 'text' && change.before !== after;
    apply(entry, 'after');
  }

  function flexAxis(element: HTMLElement) {
    if (!element.parentElement) return;
    const parent = getComputedStyle(element.parentElement);
    if (!parent.display.includes('flex')) return;
    const style = getComputedStyle(element);
    if (style.position === 'absolute' || style.position === 'fixed') return;
    if (style.flexGrow === '0' && style.flexShrink === '0' && style.flexBasis === 'auto') return;
    const inlineHorizontal = parent.writingMode === 'horizontal-tb';
    return parent.flexDirection.startsWith('row') === inlineHorizontal ? 'width' : 'height';
  }

  // A drag previews each frame, but commits both axes as one undo step on release.
  function beginResize(target: DesignTarget) {
    finish();
    const start = drafts.get(target.element);
    const mainAxis = flexAxis(target.element);
    const entry: HistoryEntry = { target, changes: [] };
    return {
      update(width?: number, height?: number) {
        const changes: Change[] = [];
        const sizes = { width, height };
        const rules: Record<string, string | undefined> = {
          width: width === undefined ? undefined : `${width}px`,
          height: height === undefined ? undefined : `${height}px`,
        };
        // A flexible basis can otherwise absorb the entire drag on the main axis.
        if (mainAxis) rules.flex = sizes[mainAxis] === undefined ? undefined : 'none';
        for (const [key, value] of Object.entries(rules)) {
          const before = start?.get(key);
          const after = value ?? before;
          if (drafts.get(target.element)?.get(key) !== after || before !== after) changes.push({ key, before, after });
        }
        if (changes.length) apply({ target, changes }, 'after');
        entry.changes = changes.filter(change => change.before !== change.after);
      },
      end(cancel: boolean) {
        if (!entry.changes.length) return;
        if (cancel) apply(entry, 'before');
        else record(entry);
      },
    };
  }

  function travel(redo: boolean) {
    finish();
    const from = redo ? future : past;
    const to = redo ? past : future;
    const entry = from.value.at(-1);
    if (!entry) return;
    from.value = from.value.slice(0, -1);
    to.value = [...to.value, entry];
    apply(entry, redo ? 'after' : 'before');
    return entry.target;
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

  return { drafts, count, past, future, finish, edit, beginResize, travel, reset };
}
