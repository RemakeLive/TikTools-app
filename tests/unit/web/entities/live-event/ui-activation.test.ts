import { mountWithPlugins } from '@/shared/lib/testing/mount.ts';
import { translator } from '@/shared/i18n/test-message.ts';
import type { DisplayEvent } from '@/types.ts';
import { expect, it } from 'vitest';
import EventCard from '@/entities/live-event/ui/EventCard.vue';
import EventRow from '@/entities/live-event/ui/EventRow.vue';
import EventDetails from '@/entities/live-event/ui/EventDetails.vue';

const t = translator();
const event: DisplayEvent = { id: 1, receivedAt: 1000, kind: 'chat', author: 'alice', nickname: 'Alice', text: 'hello' };

it('shows the native gift metrics without repeating the generated fallback as a raw comment', () => {
  const gift: DisplayEvent = {
    ...event, kind: 'gift', i18nKey: 'giftSent', text: 'sent 2× Rose (4)',
    giftDetails: { name: 'Rose', count: 2, diamonds: 4 },
  };
  const wrapper = mountWithPlugins(EventDetails, { props: { event: gift } });
  try {
    expect(wrapper.get('.event-details__primary').text()).toContain('Rose');
    expect(wrapper.get('.rm-detail-metrics').text()).toContain('4');
    expect(wrapper.text()).not.toContain(gift.text);
  } finally {
    wrapper.unmount();
  }
});

it.each([
  { name: 'card', component: EventCard },
  { name: 'row', component: EventRow },
])('preserves separate, keyboard-focusable profile and detail actions in the feed $name', async ({ component }) => {
  const wrapper = mountWithPlugins(component, { props: { event, selected: true }, attachTo: document.body });
  try {
    expect(wrapper.attributes('aria-current')).toBe('true');
    const author = wrapper.get('button[class$="__author"], button[class*="__author "]');
    const content = wrapper.get('button[class$="__content"], button[class*="__content "]');
    expect(author.attributes('aria-label')).toBe('Alice');
    expect(author.attributes('aria-description')).toBe(t('feed.openProfile', { viewer: '@alice' }));
    expect(content.attributes('aria-label')).toBe(event.text);
    expect(content.attributes('aria-description')).toContain(t('feed.openDetails', { viewer: 'Alice' }));
    if (!(author.element instanceof HTMLButtonElement)) throw new Error('Expected native profile button');
    author.element.focus();
    expect(document.activeElement).toBe(author.element);
    await author.trigger('click');
    expect(wrapper.emitted('select')).toBeUndefined();
    expect(wrapper.emitted('open-viewer')).toEqual([[{ uniqueId: 'alice', nickname: 'Alice', avatarUrl: undefined }, author.element]]);
    if (!(content.element instanceof HTMLButtonElement)) throw new Error('Expected native details button');
    content.element.focus();
    expect(document.activeElement).toBe(content.element);
    await content.trigger('click');
    expect(wrapper.emitted('select')).toEqual([[event, content.element]]);
    expect(wrapper.emitted('open-viewer')).toHaveLength(1);
  } finally {
    wrapper.unmount();
  }
});

it.each([
  { name: 'card', component: EventCard },
  { name: 'row', component: EventRow },
  { name: 'inspector', component: EventDetails },
])('shows provider artwork only at the selected occurrence in the $name', async ({ component }) => {
  const chat: DisplayEvent = {
    ...event,
    text: '🙂 Kappa Kappa',
    emotes: [{ id: '25', source: 'provider', index: 9, shortcode: 'Kappa', imageUrl: 'https://example.org/k.png' }],
  };
  const wrapper = mountWithPlugins(component, { props: { event: chat, images: true } });
  try {
    expect(wrapper.findAll('img.chat-emote')).toHaveLength(1);
    expect(wrapper.text()).toContain('🙂 Kappa');
    await wrapper.setProps({ images: false });
    expect(wrapper.find('img.chat-emote').exists()).toBe(false);
    expect(wrapper.text()).toContain(chat.text);
  } finally {
    wrapper.unmount();
  }
});
