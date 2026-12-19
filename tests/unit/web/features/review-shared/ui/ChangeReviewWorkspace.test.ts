import { enableAutoUnmount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { nextTick } from 'vue';
import { mountWithPlugins } from '@/shared/lib/testing/mount.ts';
import { activateLocale } from '@/shared/i18n/i18n.ts';
import { translator } from '@/shared/i18n/test-message.ts';
import ChangeReviewWorkspace from '../../../../../../src/web/features/review-shared/ui/ChangeReviewWorkspace.vue';
import type { ChangeReviewItem } from '../../../../../../src/web/features/review-shared/model/change-review.ts';
import { defined } from '../../../../../shared/index.ts';

const t = translator();

enableAutoUnmount(afterEach);
beforeEach(() => activateLocale('en'));

const before = { schemaVersion: 2, id: 'act-1', name: 'Invocar Pato', enabled: false, typeId: 'repo.game.spawn-enemy', config: { quantity: 1 } };
const after = { ...before, enabled: true, config: { quantity: 2 } };
const items: ChangeReviewItem[] = [
  { id: 'modified', title: 'Invocar Pato', subtitle: 'repo.game.spawn-enemy', before, after },
  { id: 'added', title: 'Minecraft gifts', before: undefined, after: { id: 'evt-1', name: 'Minecraft gifts' } },
  { id: 'deleted', title: 'R.E.P.O. gifts', before: { id: 'evt-2', name: 'R.E.P.O. gifts' }, after: undefined, leaving: true },
];

function mountWorkspace(props: Record<string, unknown> = {}) {
  return mountWithPlugins(ChangeReviewWorkspace, { attachTo: document.body, props: { items, ...props } });
}

describe('ChangeReviewWorkspace', () => {
  it('renders one collapsed card per item ordered added, modified, deleted', async () => {
    const wrapper = mountWorkspace();
    await nextTick();
    const cards = wrapper.findAll('.change-review__card');
    expect(cards).toHaveLength(3);
    expect(cards.map(card => card.get('.change-review__status').text())).toEqual([
      t('changeReview.status.added'),
      t('changeReview.status.modified'),
      t('changeReview.status.deleted'),
    ]);
    expect(wrapper.find('.change-review__fields').exists()).toBe(false);
  });

  it('expands a card inline with the chevron and shows the semantic field diff', async () => {
    const wrapper = mountWorkspace();
    await nextTick();
    const card = defined(wrapper.findAll('.change-review__card')[1]);
    const toggle = card.get('.change-review__toggle');
    expect(toggle.attributes('aria-label')).toBe(t('changeReview.expand', { name: before.name }));
    await toggle.trigger('click');
    await nextTick();
    expect(toggle.attributes('aria-label')).toBe(t('changeReview.collapse', { name: before.name }));
    const text = card.text();
    expect(text).toContain('enabled');
    expect(text).toContain('config.quantity');
    expect(card.find('.base-json-diff').exists()).toBe(false);
  });

  it('switches the expanded card to the JSON diff in code mode', async () => {
    const wrapper = mountWorkspace();
    await nextTick();
    const card = defined(wrapper.findAll('.change-review__card')[1]);
    await card.get('.change-review__toggle').trigger('click');
    const codeTab = defined(wrapper.findAll('[role="radio"]').find((radio) => radio.text() === t('changeReview.code')));
    await codeTab.trigger('click');
    await nextTick();
    expect(card.find('.base-json-diff').exists()).toBe(true);
    expect(card.find('.change-review__fields').exists()).toBe(false);
  });

  it('hides leaving items with the profile filter and reports them in the badge', async () => {
    const wrapper = mountWorkspace({ profileFilter: true });
    await nextTick();
    expect(wrapper.findAll('.change-review__card')).toHaveLength(2);
    expect(wrapper.get('.change-review__hidden-badge').text()).toContain('1');
    await wrapper.get(`[aria-label="${t('changeReview.onlyNew')}"]`).trigger('click');
    await nextTick();
    expect(wrapper.findAll('.change-review__card')).toHaveLength(3);
    expect(wrapper.find('.change-review__hidden-badge').exists()).toBe(false);
  });

  it('keeps grouped departures in the totals and restores expansion when the filter changes', async () => {
    const departing = { ...defined(items[2]), count: 3 };
    const wrapper = mountWorkspace({ profileFilter: true, items: [departing], initiallyOpen: [departing.id] });
    const filter = wrapper.get(`[aria-label="${t('changeReview.onlyNew')}"]`);
    expect(wrapper.get('.change-review__hidden-badge').text()).toBe('3');
    expect(wrapper.get('.change-review__totals .change-review__status--deleted strong').text()).toBe('3');
    expect(wrapper.find('.change-review__card').exists()).toBe(false);
    expect(wrapper.text()).not.toContain(t('changeReview.empty'));
    await filter.trigger('click');
    expect(wrapper.get('.change-review__toggle').attributes('aria-expanded')).toBe('true');
    await wrapper.get('.change-review__toggle').trigger('click');
    expect(wrapper.emitted('toggle')).toEqual([[departing.id, false]]);
    await filter.trigger('click');
    await filter.trigger('click');
    expect(wrapper.get('.change-review__toggle').attributes('aria-expanded')).toBe('false');
  });

  it('forwards the record id and the revised name for editable additions', async () => {
    const added = { ...defined(items[1]), editable: true };
    const wrapper = mountWorkspace({ items: [added] });
    await wrapper.get(`input[aria-label="${t('changeReview.recordName')}"]`).setValue('New name');
    expect(wrapper.emitted('rename')).toEqual([[added.id, 'New name']]);
    expect(added.title).toBe('Minecraft gifts');
  });

  it('hides unchanged items until the eye toggle shows them', async () => {
    const same = { id: 'same', title: 'Same', before: { a: 1 }, after: { a: 1 } };
    const wrapper = mountWorkspace({ items: [items[0], same] });
    await nextTick();
    expect(wrapper.findAll('.change-review__card')).toHaveLength(1);
    await wrapper.get(`[aria-label="${t('changeReview.showUnchanged')}"]`).trigger('click');
    await nextTick();
    expect(wrapper.findAll('.change-review__card')).toHaveLength(2);
  });

  it('shows the empty state when nothing is visible', async () => {
    const wrapper = mountWorkspace({ items: [] });
    await nextTick();
    expect(wrapper.text()).toContain(t('changeReview.empty'));
  });
});
