/**
 * Remake UI teleports both inspector surfaces to body. Native showModal()
 * makes that subtree inert, so follow the most recently opened modal.
 * Keep the launcher in the status bar and let the browser handle focus.
 */
export function followModalHost(): () => void {
  const dialogs = new Set(document.querySelectorAll<HTMLDialogElement>('dialog:modal'));
  const surfaces = new Set<Element>();
  const selector = '[data-design-devtools]';

  function sync(records: MutationRecord[]) {
    // Ignore unrelated feed mutations, even while the inspector is closed.
    let changed = records.length === 0;
    for (const { target, type, addedNodes } of records) {
      if (type === 'childList') {
        // Vue can leave a v-if anchor in a former host after closing the
        // inspector. Recover recreated surfaces even inside a closed dialog.
        if (target === document.body || target instanceof HTMLDialogElement) {
          for (const node of addedNodes) {
            if (node instanceof Element && node.matches(selector)) {
              surfaces.add(node);
              changed = true;
            }
          }
        }
        continue;
      }
      if (target instanceof HTMLDialogElement) {
        changed = true;
        dialogs.delete(target);
        if (target.matches(':modal')) dialogs.add(target);
      }
    }
    // A parent can unmount its dialog without a close event.
    for (const dialog of dialogs) {
      if (!dialog.isConnected || !dialog.matches(':modal')) {
        dialogs.delete(dialog);
        changed = true;
      }
    }
    for (const element of surfaces) {
      if (!element.parentElement) surfaces.delete(element);
    }
    if (!changed) return;
    const host = Array.from(dialogs).at(-1) ?? document.body;

    for (const element of surfaces) {
      if (element.parentElement !== host) host.append(element);
    }
  }

  const observer = new MutationObserver(sync);
  observer.observe(document.body, { subtree: true, childList: true, attributeFilter: ['open'] });
  for (const element of document.querySelectorAll('body > [data-design-devtools]')) surfaces.add(element);
  sync([]);
  return () => {
    observer.disconnect();
    for (const element of surfaces) {
      if (element.parentElement && element.parentElement !== document.body) document.body.append(element);
    }
  };
}
