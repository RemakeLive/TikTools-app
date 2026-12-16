import type { ComponentInternalInstance } from 'vue';
import { designFields, type DesignField } from '@/shared/lib/design-props.ts';

export interface DesignTarget {
  element: HTMLElement;
  label: string;
  file?: string;
  uid?: number;
  fields: DesignField[];
}

function ownerOf(element: HTMLElement): ComponentInternalInstance | null {
  return Reflect.get(element, '__vueParentComponent') ?? null;
}

function component(owner: ComponentInternalInstance, element: HTMLElement): DesignTarget | undefined {
  const file = owner.type.__file?.replaceAll('\\', '/').replace(/^.*\/src\/web\//, 'src/web/');
  const root = owner.vnode.el;
  if (!file || !(root instanceof HTMLElement) || !root.contains(element)) return;
  const label = file.split('/').pop()?.replace(/\.vue$/, '') ?? file;
  return { element: root, label, file, uid: owner.uid, fields: designFields(owner) };
}

export function designTargets(element: HTMLElement): DesignTarget[] {
  const targets: DesignTarget[] = [{ element, label: element.localName, fields: [] }];
  // Vue's development renderer supplies the owner of each rendered DOM node.
  for (let owner = ownerOf(element); owner; owner = owner.parent) {
    const target = component(owner, element);
    if (target) targets.push(target);
  }
  return targets;
}

export interface FinderRow {
  target: DesignTarget;
  caption: string;
  depth: number;
  screen: boolean;
}

// Only use presentation labels. Never index form values, setup state or arbitrary slot contents.
function captionFor({ element }: DesignTarget): string {
  const title = element.querySelector(':scope > header > :is(h2,h3), :scope > .base-empty-state__title');
  const label = element.matches('button, .base-switch') ? element.textContent : title?.textContent;
  const hint = element.matches('.base-text-field') ? element.querySelector('input')?.placeholder : '';
  return (label?.trim() || element.getAttribute('aria-label') || hint || '').slice(0, 64);
}

export function findComponents(app: HTMLElement): FinderRow[] {
  const rows: FinderRow[] = [];
  const depths = new Map<number, number>();
  for (const element of app.querySelectorAll('*')) {
    if (!(element instanceof HTMLElement) || element.closest('[data-design-devtools]')) continue;
    let parent = ownerOf(element);
    if (!parent || depths.has(parent.uid)) continue;
    const ancestors: DesignTarget[] = [];
    while (parent && !depths.has(parent.uid)) {
      const target = component(parent, element);
      if (target) ancestors.push(target);
      parent = parent.parent;
    }
    let depth = parent ? (depths.get(parent.uid) ?? -1) + 1 : 0;
    for (const target of ancestors.reverse()) {
      if (target.uid === undefined) continue;
      depths.set(target.uid, depth);
      const root = target.element;
      if (!root.getClientRects().length && !root.hasAttribute('data-design-preview')) continue;
      rows.push({ target, caption: captionFor(target), depth, screen: Boolean(root.closest('main')) });
      depth++;
    }
  }
  return rows;
}

export function createStylePreview(element: HTMLElement): { style: CSSStyleDeclaration; dispose: () => void } | undefined {
  const marker = 'data-design-preview';
  const id = crypto.randomUUID();
  const stylesheet = document.createElement('style');
  document.head.append(stylesheet);
  const sheet = stylesheet.sheet;
  if (!sheet) {
    stylesheet.remove();
    return;
  }
  const rule = sheet.cssRules[sheet.insertRule(`[${marker}="${id}"] {}`)];
  if (!(rule instanceof CSSStyleRule)) {
    stylesheet.remove();
    return;
  }
  element.setAttribute(marker, id);
  return {
    style: rule.style,
    dispose() {
      stylesheet.remove();
      if (element.getAttribute(marker) === id) element.removeAttribute(marker);
    },
  };
}
