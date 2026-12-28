import { defineComponent } from 'vue';
import { expect, test } from 'vitest';
import { mountWithPlugins } from '@/shared/lib/testing/mount.ts';
import { useWebActivity } from '@/web-app/activity.ts';
import { installWorkspace } from '@/web-app/workspace.ts';

test('only the final gift in a streak consumes the ID and awards points once', () => {
  const view = defineComponent({
    setup: () => ({ activity: useWebActivity() }),
    render: () => null,
  });
  const wrapper = mountWithPlugins(view, { global: { plugins: [installWorkspace] } });
  const { activity } = wrapper.vm;
  activity.start('host', '42');
  const packet = {
    type: 'gift', msgId: '1000', isHistory: false,
    user: { nickname: 'Ana', uniqueId: 'ana' }, giftName: 'Rose', streakable: true,
  } as const;
  const final = { ...packet, repeatCount: 3, repeatEnd: true };
  expect(activity.push('42', { ...packet, repeatCount: 1, repeatEnd: false })).toBe(false);
  expect(activity.push('42', final)).toBe(true);
  expect(activity.push('42', final)).toBe(false);
  expect(activity.totals.gift).toBe(3);
  expect(activity.feed.events).toHaveLength(1);
  expect(activity.feed.events[0]?.points).toBe(3 * activity.rates.gift);
  activity.reset(true);
  expect(activity.feed.events).toHaveLength(0);
  expect(activity.totals.gift).toBe(0);
  wrapper.unmount();
});
