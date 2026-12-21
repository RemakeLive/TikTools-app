import { mount } from '@vue/test-utils';
import { defineComponent, h, nextTick, ref, watch } from 'vue';
import { expect, test } from 'vitest';
import { provideGuideTaskState, useGuideTaskState } from '@/features/guided-help/model/guide-task-state.ts';

test('header task state reads mounted surfaces and reacts to their evidence', async () => {
  const first = ref(false);
  const second = ref(false);
  const showSecond = ref(true);
  const source = (read: () => boolean) => defineComponent({
    setup() {
      useGuideTaskState(() => ({ 'diagnostics.inspected': read() }));
      return () => h('span');
    },
  });
  const First = source(() => first.value);
  const Second = source(() => second.value);
  const complete = ref<boolean | undefined>();
  const wrapper = mount(defineComponent({
    setup() {
      const read = provideGuideTaskState();
      watch(() => read()['diagnostics.inspected'], (value) => { complete.value = value; });
      return () => h('div', [h(First), showSecond.value ? h(Second) : null]);
    },
  }));
  try {
    await nextTick();
    expect(complete.value).toBe(false);
    second.value = true;
    await nextTick();
    expect(complete.value).toBe(true);
    showSecond.value = false;
    await nextTick();
    expect(complete.value).toBe(false);
  } finally {
    wrapper.unmount();
  }
});
