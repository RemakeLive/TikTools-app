import { mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import { describe, expect, it } from 'vitest';
import { designFields } from '../../../../../../src/web/shared/lib/design-props.ts';
import BaseEmptyState from '../../../../../../src/web/shared/ui/empty-state/BaseEmptyState.vue';
import { defined } from '../../../../../shared/index.ts';

describe('BaseEmptyState', () => {
  it('previews the title without changing the prop and restores the latest value', async () => {
    const wrapper = mount(BaseEmptyState, {
      props: { title: 'Original', description: 'Add an item' },
      slots: { default: '<button>Add</button>' },
    });
    const title = defined(designFields(wrapper.vm.$).find(field => field.name === 'title'));
    expect(wrapper.find('.base-empty-state__icon').exists()).toBe(false);
    expect(wrapper.get('.base-empty-state__description').text()).toBe('Add an item');
    expect(wrapper.get('button').text()).toBe('Add');
    title.preview('Preview');
    await nextTick();
    expect(wrapper.get('.base-empty-state__title').text()).toBe('Preview');
    expect(wrapper.props().title).toBe('Original');
    await wrapper.setProps({ title: 'Updated' });
    expect(wrapper.get('.base-empty-state__title').text()).toBe('Preview');
    title.preview();
    await nextTick();
    expect(wrapper.get('.base-empty-state__title').text()).toBe('Updated');
  });

  it('forwards the icon and default slots when present', () => {
    const wrapper = mount(BaseEmptyState, {
      props: { title: 'Empty' },
      slots: { icon: '<svg />', default: '<button>Add</button>' },
    });
    expect(wrapper.get('.base-empty-state__icon').find('svg').exists()).toBe(true);
    expect(wrapper.get('button').text()).toBe('Add');
    expect(wrapper.find('.base-empty-state__description').exists()).toBe(false);
  });
});
