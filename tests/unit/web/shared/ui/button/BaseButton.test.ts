import { mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import { describe, expect, it, vi } from 'vitest';
import { designFields } from '../../../../../../src/web/shared/lib/design-props.ts';
import BaseButton from '../../../../../../src/web/shared/ui/button/BaseButton.vue';
import BaseIconButton from '../../../../../../src/web/shared/ui/button/BaseIconButton.vue';
import { defined } from '../../../../../shared/index.ts';

describe('BaseButton', () => {
  it('renders a non-submitting button with its label', () => {
    const wrapper = mount(BaseButton, { slots: { default: 'Start' } });
    expect(wrapper.attributes('type')).toBe('button');
    expect(wrapper.text()).toBe('Start');
    expect(wrapper.attributes('aria-pressed')).toBeUndefined();
  });

  it('applies variant, size and block modifiers', () => {
    const wrapper = mount(BaseButton, { props: { variant: 'primary', size: 'sm', block: true } });
    expect(wrapper.classes()).toEqual(
      expect.arrayContaining(['base-button--primary', 'base-button--sm', 'base-button--block']),
    );
  });

  it('exposes toggle state and blocks clicks when disabled', async () => {
    const wrapper = mount(BaseButton, { props: { pressed: true, disabled: true } });
    expect(wrapper.attributes('aria-pressed')).toBe('true');
    await wrapper.trigger('click');
    expect(wrapper.emitted('click')).toBeUndefined();
  });

  it('previews the variant without changing the parent prop and restores the latest value', async () => {
    const wrapper = mount(BaseButton, { props: { variant: 'primary' } });
    const variant = defined(designFields(wrapper.vm.$).find(field => field.name === 'variant'));
    variant.preview('danger');
    await nextTick();
    expect(wrapper.classes()).toContain('base-button--danger');
    expect(wrapper.props().variant).toBe('primary');
    await wrapper.setProps({ variant: 'ghost' });
    expect(wrapper.classes()).toContain('base-button--danger');
    variant.preview();
    await nextTick();
    expect(wrapper.classes()).toContain('base-button--ghost');
    expect(wrapper.classes()).not.toContain('base-button--danger');
  });

  it('forwards icon-only slots, attributes and clicks without a phantom label', async () => {
    const onClick = vi.fn();
    const wrapper = mount(BaseButton, {
      attrs: { 'data-example': 'action', onClick },
      slots: { icon: '<svg aria-hidden="true" />' },
    });
    expect(wrapper.attributes('data-example')).toBe('action');
    expect(wrapper.find('svg').exists()).toBe(true);
    expect(wrapper.find('.base-button__label').exists()).toBe(false);
    await wrapper.trigger('click');
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});

describe('BaseIconButton', () => {
  it('uses the label as accessible name', () => {
    const wrapper = mount(BaseIconButton, { props: { label: 'Add source' }, slots: { default: '<svg />' } });
    expect(wrapper.attributes('aria-label')).toBe('Add source');
    expect(wrapper.classes()).toContain('base-icon-button--ghost');
  });
});
