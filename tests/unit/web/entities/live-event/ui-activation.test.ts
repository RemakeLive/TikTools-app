import { mountWithPlugins } from '@/shared/lib/testing/mount.ts';
import { translator } from '@/shared/i18n/test-message.ts';
import type { DisplayEvent } from '@/types.ts';
import { expect, it } from 'vitest';
import EventCard from '@/entities/live-event/ui/EventCard.vue';
import EventRow from '@/entities/live-event/ui/EventRow.vue';

const t = translator();
const event: DisplayEvent = { id: 1, receivedAt: 1000, kind: 'chat', author: 'alice', nickname: 'Alice', text: 'hello' };

it.each([
  { name: 'card', component: EventCard },
  { name: 'row', component: EventRow },
])('preserves separate, keyboard-focusable profile and detail actions in the feed $name', async ({ component }) => {
  const wrapper = mountWithPlugins(component, { props: { event, selected: true }, attachTo: document.body });
  try {
    expect(wrapper.attributes('aria-current')).toBe('true');
    const author = wrapper.get('button[class$="__author"], button[class*="__author "]');
    const content = wrapper.get('button[class$="__content"], button[class*="__content "]');
    expect(author.attributes('aria-label')).toBe(t('feed.openProfile', { viewer: '@alice' }));
    expect(content.attributes('aria-label')).toBe(t('feed.openDetails', { viewer: 'Alice' }));
    if (!(author.element instanceof HTMLButtonElement)) throw new Error('Expected native profile button');
    author.element.focus();
    expect(document.activeElement).toBe(author.element);
    await author.trigger('click');
    expect(wrapper.emitted('select')).toBeUndefined();
    expect(wrapper.emitted('open-viewer')).toEqual([[{ uniqueId: 'alice', nickname: 'Alice', avatarUrl: undefined }]]);
    if (!(content.element instanceof HTMLButtonElement)) throw new Error('Expected native details button');
    content.element.focus();
    expect(document.activeElement).toBe(content.element);
    await content.trigger('click');
    expect(wrapper.emitted('select')).toEqual([[event]]);
    expect(wrapper.emitted('open-viewer')).toHaveLength(1);
  } finally {
    wrapper.unmount();
  }
});
