// Capture intent before the workspace's own handlers can change the route or state.
// Synthetic clicks made by registered guide actions must never pause the showcase.
const interactionEvents = ['pointerdown', 'click', 'keydown', 'wheel', 'beforeinput'] as const;

export function watchShowcaseInteraction(root: Document, pause: () => void): () => void {
  const onInteraction = (event: Event) => {
    if (!event.isTrusted) return;
    if (event instanceof KeyboardEvent && ['Shift', 'Control', 'Alt', 'Meta'].includes(event.key)) return;
    pause();
  };
  for (const type of interactionEvents) root.addEventListener(type, onInteraction, { capture: true, passive: true });
  return () => {
    for (const type of interactionEvents) root.removeEventListener(type, onInteraction, true);
  };
}
