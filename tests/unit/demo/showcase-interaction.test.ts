import { describe, expect, it, vi } from 'vitest';
import { watchShowcaseInteraction } from '@demo/showcase/interaction.ts';

describe('showcase interaction detector', () => {
  it('ignores synthetic guide clicks and removes capture listeners on disposal', () => {
    const pause = vi.fn();
    const root = document.implementation.createHTMLDocument();
    const stop = watchShowcaseInteraction(root, pause);
    root.body.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    root.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));
    expect(pause).not.toHaveBeenCalled();
    stop();
    root.body.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(pause).not.toHaveBeenCalled();
  });
});
