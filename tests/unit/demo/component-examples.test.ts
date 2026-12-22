import { enableAutoUnmount } from '@vue/test-utils';
import { afterEach, describe, expect, it } from 'vitest';
import type { Component } from 'vue';
import { mountWithPlugins } from '@/shared/lib/testing/mount.ts';
import { componentFamilies } from '../../../scripts/lib/site-artifacts.ts';
import { defined } from '../../shared/index.ts';

enableAutoUnmount(afterEach);

const examples = import.meta.glob<{ default: Component }>(
  '../../../src/web/demo/examples/*.vue',
  { eager: true },
);

const familyOf = (path: string): string =>
  defined(path.split('/').at(-1), 'the example file name').replace('.vue', '');

describe('demo component examples', () => {
  for (const [path, example] of Object.entries(examples)) {
    it(`renders the ${familyOf(path)} example across preview states`, () => {
      for (const state of ['normal', 'disabled', 'loading', 'empty', 'error']) {
        const wrapper = mountWithPlugins(example.default, {
          props: { state, locale: 'en' },
        });
        const rendered = wrapper.find('.component-example').exists()
          || wrapper.find('.change-review-example').exists();
        expect(rendered, `${path} in ${state} state`).toBe(true);
        const root = wrapper.find('.component-example').exists()
          ? wrapper.find('.component-example')
          : wrapper.find('.change-review-example');
        // Examples that expose their state must receive it (not stay normal).
        const declared = root.attributes('data-state');
        if (declared !== undefined) {
          expect(declared, `${path} in ${state} state`).toBe(state);
        }
        if (familyOf(path) === 'buttons' && (state === 'disabled' || state === 'loading')) {
          expect(wrapper.get('button').attributes('disabled'), `${path} ${state}`).toBeDefined();
        }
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
