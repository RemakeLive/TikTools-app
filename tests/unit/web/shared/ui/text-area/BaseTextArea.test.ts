import { describe, expect, it } from 'vitest';
import { mountWithPlugins } from '@/shared/lib/testing/mount.ts';
import BaseTextArea from '../../../../../../src/web/shared/ui/text-area/BaseTextArea.vue';

describe('BaseTextArea', () => {
  it('keeps label and accessibility attributes on the editable control', () => {
    const wrapper = mountWithPlugins(BaseTextArea, {
      attrs: { id: 'content', class: 'wide', 'aria-describedby': 'hint', name: 'content' },
    });
    expect(wrapper.get('textarea').attributes()).toMatchObject({
      id: 'content', 'aria-describedby': 'hint', name: 'content',
    });
    expect(wrapper.attributes('id')).toBeUndefined();
    expect(wrapper.classes()).toContain('wide');
  });

  it('forwards focus and selection methods to the textarea', () => {
    const wrapper = mountWithPlugins(BaseTextArea, {
      attachTo: document.body,
      props: { modelValue: 'Hello' },
    });
    try {
      const area = wrapper.get('textarea').element;
      wrapper.vm.focus();
      expect(document.activeElement).toBe(area);
      wrapper.vm.select();
      expect(wrapper.vm.selection()).toEqual({ start: 0, end: 5 });
      wrapper.vm.setSelection(1, 3);
      expect(wrapper.vm.selection()).toEqual({ start: 1, end: 3 });
    } finally {
      wrapper.unmount();
    }
  });
});
