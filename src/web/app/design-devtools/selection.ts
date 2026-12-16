import type { ComponentInternalInstance } from 'vue';

export interface DesignTarget {
  element: HTMLElement;
  label: string;
  file?: string;
}

export function designTargets(element: HTMLElement): DesignTarget[] {
  const targets: DesignTarget[] = [{ element, label: element.localName }];
  // Vue's development renderer supplies the owner of each rendered DOM node.
  let owner: ComponentInternalInstance | null = Reflect.get(element, '__vueParentComponent') ?? null;
  while (owner) {
    const file = owner.type.__file?.replaceAll('\\', '/');
    const root = owner.vnode.el;
    if (file && root instanceof HTMLElement && root.contains(element)) {
      targets.push({ element: root, label: file.split('/').pop() ?? file, file });
    }
    owner = owner.parent;
  }
  return targets;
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
