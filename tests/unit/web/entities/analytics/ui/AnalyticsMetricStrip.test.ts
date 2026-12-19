import { afterEach, describe, expect, it, vi } from 'vitest';
import { enableAutoUnmount } from '@vue/test-utils';
import type { AnalyticsTotals } from '../../../../../../src/shared/messages.ts';
import AnalyticsMetricStrip from '../../../../../../src/web/entities/analytics/ui/AnalyticsMetricStrip.vue';
import { mountWithPlugins } from '@/shared/lib/testing/mount.ts';
import { formatDayLabel } from '@/entities/analytics/lib/analytics-range.ts';
import { translator } from '@/shared/i18n/test-message.ts';

const t = translator();

enableAutoUnmount(afterEach);
afterEach(() => {
  vi.useRealTimers();
});

const totals: AnalyticsTotals = {
  chats: 100,
  giftEvents: 0,
  gifts: 0,
  diamonds: 0,
  likeEvents: 0,
  likes: 0,
  joins: 0,
  follows: 0,
  shares: 0,
  peakViewers: 0,
};

function mountStrip() {
  return mountWithPlugins(AnalyticsMetricStrip, {
    attachTo: document.body,
    props: {
      totals,
      previousTotals: null,
      days: [{ day: 20281, ...totals }],
      startDay: 20275,
      endDay: 20281,
    },
  });
}

describe('AnalyticsMetricStrip preview', () => {
  it('opens the preview after the hover delay and closes on leave', async () => {
    vi.useFakeTimers();
    const card = mountStrip().get('button');
    await card.trigger('pointerenter', { pointerType: 'mouse' });
    expect(card.attributes('aria-expanded')).toBe('false');
    await vi.advanceTimersByTimeAsync(300);
    expect(card.attributes('aria-expanded')).toBe('true');
    expect(card.get('.rm-metrics__preview').isVisible()).toBe(true);
    expect(card.get('.rm-metrics__preview').text()).toContain('100');
    await card.trigger('pointerleave', { pointerType: 'mouse' });
    expect(card.attributes('aria-expanded')).toBe('false');
  });

  it('closes a hover preview on Escape even when focus is elsewhere', async () => {
    vi.useFakeTimers();
    const card = mountStrip().get('button');
    await card.trigger('pointerenter', { pointerType: 'mouse' });
    await vi.advanceTimersByTimeAsync(300);
    expect(card.attributes('aria-expanded')).toBe('true');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await vi.advanceTimersByTimeAsync(0);
    expect(card.attributes('aria-expanded')).toBe('false');
  });

  it('uses a localized peak date and the host total over the full span for the daily average', async () => {
    const wrapper = mountStrip();
    await wrapper.setProps({
      totals: { ...totals, peakViewers: 140 },
      days: [
        { day: 20280, ...totals, peakViewers: 140 },
        { day: 20281, ...totals, peakViewers: 70 },
      ],
    });
    const card = wrapper.get('[role="listitem"]:last-child button');
    await card.trigger('focus');
    expect(card.attributes('aria-expanded')).toBe('true');
    const stats = card.get('.rm-metrics__stats');
    expect(stats.text()).toContain(t('analytics.kpi.average'));
    expect(stats.get('b').text()).toBe('20');
    expect(stats.text()).toContain(formatDayLabel(20280, 'en') + ' · 140');
  });

  it('retains the half-percent threshold and marks growth from zero as new', async () => {
    const wrapper = mountStrip();
    await wrapper.setProps({
      totals: { ...totals, chats: 1002, gifts: 1 },
      previousTotals: { ...totals, chats: 1000 },
    });
    expect(wrapper.get('button .rm-metrics__change').text()).toBe('=');
    expect(wrapper.text()).toContain('▲ ' + t('analytics.kpi.new'));
  });
});
