import { enableAutoUnmount } from '@vue/test-utils';
import { afterEach, describe, expect, it } from 'vitest';
import type { Component } from 'vue';
import { mountWithPlugins } from '@/shared/lib/testing/mount.ts';
import { componentFamilies } from '../../../docs/scripts/component-families.ts';
import { defined } from '../../shared/index.ts';

enableAutoUnmount(afterEach);

const examples = import.meta.glob<{ default: Component }>(
  '../../../docs/examples/*.vue',
  { eager: true },
);

const familyOf = (path: string): string =>
  defined(path.split('/').at(-1), 'the example file name').replace('.vue', '');

describe('demo component examples', () => {
  for (const [path, example] of Object.entries(examples)) {
    it(`renders the ${familyOf(path)} example in normal, disabled and loading states`, () => {
      for (const state of ['normal', 'disabled', 'loading']) {
        const wrapper = mountWithPlugins(example.default, {
          props: { state, locale: 'en' },
        });
        const rendered = wrapper.find('.component-example').exists()
          || wrapper.find('.change-review-example').exists();
        expect(rendered, `${path} in ${state} state`).toBe(true);
        wrapper.unmount();
      }
    });
  }

  it('provides an example for every documented component family', () => {
    const families = new Set(Object.keys(examples).map(familyOf));
    for (const family of Object.keys(componentFamilies)) {
      expect(families.has(family), family).toBe(true);
    }
  });
});
