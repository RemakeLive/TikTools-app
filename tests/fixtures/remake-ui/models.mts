import { mount } from '@vue/test-utils';
import Radio from './Radio.vue';
import List from './List.vue';

const radio = mount(Radio<string>, { props: { value: 'a', modelValue: 'a' } });
radio.setProps({ modelValue: 'b' });
radio.props('modelValue');
const list = mount(List<string, string>, { props: { items: ['a'], itemKey: (s: string) => s, selected: 'a' } });
list.setProps({ selected: 'b' });
list.props('selected');

// Verify the real application adapters preserve the same numeric model types.
import BaseRadio from '@/shared/ui/radio/BaseRadio.vue';
import BaseList from '@/shared/ui/list/BaseList.vue';
const numberRadio = mount(BaseRadio<number>, { props: { value: 1, modelValue: 1 } });
numberRadio.setProps({ modelValue: 2 });
const numberList = mount(BaseList<string, number>, {
  props: { items: ['a'], itemKey: (s: string) => s.length, selected: 1 },
});
numberList.setProps({ selected: 2 });
export const radioValue: number | undefined = numberRadio.props('modelValue');
export const listValue: number | null | undefined = numberList.props('selected');
