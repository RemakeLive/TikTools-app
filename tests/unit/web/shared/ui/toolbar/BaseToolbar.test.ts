import { enableAutoUnmount, mount } from '@vue/test-utils';
import { afterEach, describe, expect, it } from 'vitest';
import BaseSplitter from '../../../../../../src/web/shared/ui/splitter/BaseSplitter.vue';
import BaseToolbar from '../../../../../../src/web/shared/ui/toolbar/BaseToolbar.vue';
import { defined } from '../../../../../shared/index.ts';

enableAutoUnmount(afterEach);

describe('BaseToolbar', () => {
  it('keeps a single tab stop and moves focus with arrow keys', async () => {
    const wrapper = mount(BaseToolbar, {
      attachTo: document.body,
      attrs: { 'aria-label': 'Sources' },
      slots: { default: '<button>Add</button><button disabled>Paste</button><button>Remove</button>' },
    });
    const buttons = wrapper.findAll('button');
    const add = defined(buttons[0]);
    const remove = defined(buttons[2]);
    expect(add.element.tabIndex).toBe(0);
    expect(remove.element.tabIndex).toBe(-1);
    add.element.focus();
    await add.trigger('keydown', { key: 'ArrowRight' });
    expect(document.activeElement).toBe(remove.element);
    expect(remove.element.tabIndex).toBe(0);
    expect(add.element.tabIndex).toBe(-1);
    await remove.trigger('keydown', { key: 'ArrowRight' });
    expect(document.activeElement).toBe(add.element);
  });

  it('does not cancel caret navigation in an input', () => {
    const wrapper = mount(BaseToolbar, {
      attachTo: document.body,
      slots: { default: '<button>Add</button><input value="Hello"><button>Remove</button>' },
    });
    const input = wrapper.get('input').element;
    input.focus();
    input.setSelectionRange(2, 2);
    for (const key of ['ArrowLeft', 'Home', 'End']) {
      const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
      input.dispatchEvent(event);
      expect(event.defaultPrevented).toBe(false);
      expect(document.activeElement).toBe(input);
      expect(input.selectionStart).toBe(2);
    }
  });
});

describe('BaseSplitter', () => {
  it('resizes with the keyboard within its bounds', async () => {
    const wrapper = mount(BaseSplitter, {
      props: {
        size: 200,
        min: 120,
        max: 300,
        step: 50,
        handleLabel: 'Resize panels',
        'onUpdate:size': (value: number) => wrapper.setProps({ size: value }),
      },
    });
    const handle = wrapper.get('[role="separator"]');
    expect(handle.attributes()).toMatchObject({
      'aria-label': 'Resize panels',
      'aria-valuenow': '200',
      'aria-valuemin': '120',
      'aria-valuemax': '300',
    });
    await handle.trigger('keydown', { key: 'ArrowLeft' });
    expect(wrapper.props('size')).toBe(150);
    await handle.trigger('keydown', { key: 'ArrowLeft' });
    expect(wrapper.props('size')).toBe(120);
    await handle.trigger('keydown', { key: 'Home' });
    expect(wrapper.props('size')).toBe(120);
  });

  it('keeps the displayed size within changing bounds', async () => {
    const wrapper = mount(BaseSplitter, { props: { min: 80, max: 120, handleLabel: 'Resize panels' } });
    const handle = wrapper.get('[role="separator"]');
    expect(handle.attributes('aria-label')).toBe('Resize panels');
    expect(handle.attributes('aria-valuenow')).toBe('120');
    await wrapper.setProps({ max: 200 });
    expect(handle.attributes('aria-valuenow')).toBe('200');
    await wrapper.setProps({ max: 300 });
    expect(handle.attributes('aria-valuenow')).toBe('240');
    expect(wrapper.emitted('update:size')).toBeUndefined();
  });
});
