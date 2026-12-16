import { mountWithPlugins as mount } from '@/shared/lib/testing/mount.ts';
import { nextTick } from 'vue';
import { describe, expect, it } from 'vitest';
import { designFields } from '../../../../../src/web/shared/lib/design-props.ts';
import BasePanel from '../../../../../src/web/shared/ui/panel/BasePanel.vue';
import BaseTextField from '../../../../../src/web/shared/ui/text-field/BaseTextField.vue';
import { defined } from '../../../../shared/index.ts';

describe('visual previews', () => {
  it('keeps the preview on one instance and restores the latest parent value', async () => {
    const panel = mount(BasePanel, { props: { title: 'Initial' } });
    const sibling = mount(BasePanel, { props: { title: 'Sibling' } });
    const title = defined(designFields(panel.vm.$).find(field => field.name === 'title'));
    title.preview('Preview');
    await panel.setProps({ title: 'Updated' });
    expect(panel.get('h2').text()).toBe('Preview');
    expect(sibling.get('h2').text()).toBe('Sibling');
    expect(panel.props().title).toBe('Updated');
    title.preview();
    await nextTick();
    expect(panel.get('h2').text()).toBe('Updated');
  });

  it('omits slot-controlled subtitles and never exposes the field model', () => {
    const panel = mount(BasePanel, { props: { title: 'Title' }, slots: { subtitle: 'Slot' } });
    expect(designFields(panel.vm.$).map(field => field.name)).not.toContain('subtitle');
    const field = mount(BaseTextField, { props: { type: 'password', modelValue: 'sensitive' } });
    expect(designFields(field.vm.$).map(control => control.name)).toEqual(['size', 'placeholder']);
  });
});
