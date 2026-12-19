import { mount } from '@vue/test-utils';
import Radio from './Radio.vue';
import List from './List.vue';

const radio = mount(Radio<string>, { props: { value: 'a', modelValue: 'a' } });
radio.setProps({ modelValue: 'b' });
radio.props('modelValue');
const list = mount(List<string, string>, { props: { items: ['a'], itemKey: (s: string) => s, selected: 'a' } });
list.setProps({ selected: 'b' });
list.props('selected');
