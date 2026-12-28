import { afterEach, describe, expect, it } from 'vitest';
import { enableAutoUnmount } from '@vue/test-utils';
import { nextTick } from 'vue';
import type { AnalyticsTotals } from '@shared/messages.ts';
import AnalyticsMetricStrip from '@/entities/analytics/ui/AnalyticsMetricStrip.vue';
import { mountWithPlugins } from '@/shared/lib/testing/mount.ts';
import { formatDayLabel } from '@/entities/analytics/lib/analytics-range.ts';
import { translator } from '@/shared/i18n/test-message.ts';

const t = translator();

enableAutoUnmount(afterEach);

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
  it('replaces the visible sparkline with inline details on hover, then restores it', async () => {
    const card = mountStrip().get('button');
    expect(card.attributes('aria-expanded')).toBe('false');
    const sparkline = card.get('.rm-metrics__preview svg');
    expect(sparkline.isVisible()).toBe(true);
    await card.trigger('pointerenter', { pointerType: 'mouse' });
    expect(card.attributes('aria-expanded')).toBe('true');
    expect(sparkline.isVisible()).toBe(false);
    expect(card.get('.rm-metrics__stats').isVisible()).toBe(true);
    expect(card.get('.rm-metrics__stats').text()).toContain('100');
    await card.trigger('pointerleave', { pointerType: 'mouse' });
    expect(card.attributes('aria-expanded')).toBe('false');
    expect(sparkline.isVisible()).toBe(true);
  });

  it('closes a hover preview on Escape even when focus is elsewhere', async () => {
    const card = mountStrip().get('button');
    await card.trigger('pointerenter', { pointerType: 'mouse' });
    expect(card.attributes('aria-expanded')).toBe('true');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await nextTick();
    expect(card.attributes('aria-expanded')).toBe('false');
  });

  it('retains the period peak but averages each daily peak across the full span', async () => {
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
    expect(card.get('.rm-metrics__value strong').text()).toBe('140');
    expect(stats.get('b').text()).toBe('30');
    expect(stats.text()).toContain(formatDayLabel(20280, 'en') + ' · 140');
  });

  it('uses hourly samples for a single day while retaining its daily total', async () => {
    const wrapper = mountStrip();
    await wrapper.setProps({
      startDay: 20281,
      hours: [{ hour: 9, ...totals, chats: 35 }, { hour: 14, ...totals, chats: 65 }],
    });
    const card = wrapper.get('button');
    await card.trigger('focus');
    expect(card.get('.rm-metrics__value strong').text()).toBe('100');
    expect(card.get('.rm-metrics__stats').text()).toContain(t('analytics.insights.peakHour'));
    expect(card.get('.rm-metrics__stats').text()).toContain('14:00 · 65');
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
