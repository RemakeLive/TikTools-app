import { reactive } from 'vue';
import { systemDay } from '@/entities/analytics/lib/analytics-range.ts';
import { useAnalyticsStore } from '@/entities/analytics/model/analytics-store.ts';
import { useConnectionStore } from '@/entities/connection/model/connection-store.ts';
import { useLiveFeedStore } from '@/entities/live-event/model/live-feed-store.ts';
import { usePointsStore } from '@/entities/points/model/points-store.ts';
import type { AnalyticsTotals, UiEvent, ViewerRecord } from '@shared/messages.ts';
import { KICK_PROVIDER_ID } from './api/discovery.ts';
import type { WebLiveEvent } from './api/live-client.ts';

export const initialRates = { chat: 1, gift: 10, follow: 5, share: 3, like: 0, join: 0 };
type Activity = keyof typeof initialRates;
type Participant = ViewerRecord & { gifts: number };
const metrics = { chat: 'chats', gift: 'gifts', follow: 'follows', share: 'shares', like: 'likes', join: 'joins' } as const;
const labels = {
  chat: 'chatMessage', gift: 'giftSent', join: 'joinedLive', like: 'likeSent',
  share: 'sharedLive', follow: 'followedCreator',
};
const maxParticipants = 5000;
const rankingDelay = 200;

function emptyTotals(): AnalyticsTotals {
  return { chats: 0, gifts: 0, giftEvents: 0, likes: 0, likeEvents: 0, shares: 0, follows: 0, joins: 0, peakViewers: 0, diamonds: 0 };
}

function bucket(rows: Map<number, AnalyticsTotals>, key: number) {
  let row = rows.get(key);
  if (!row) {
    row = emptyTotals();
    rows.set(key, row);
  }
  return row;
}

export function useWebActivity() {
  const connection = useConnectionStore();
  const feed = useLiveFeedStore();
  const points = usePointsStore();
  const analytics = useAnalyticsStore();
  const viewers = new Map<string, Participant>();
  const totals = emptyTotals();
  const days = new Map<number, AnalyticsTotals>();
  const hours = new Map<number, AnalyticsTotals>();
  let startedAt = 0;
  const rates = reactive({ ...initialRates });
  let pending: ReturnType<typeof setTimeout> | undefined;

  function record(now: number, event: Activity | 'roomUser', count: number) {
    for (const row of [totals, bucket(days, systemDay(now)), bucket(hours, new Date(now).getHours())]) {
      if (event === 'roomUser') row.peakViewers = Math.max(row.peakViewers, count);
      else {
        row[metrics[event]] += count;
        if (event === 'gift') row.giftEvents++;
        if (event === 'like') row.likeEvents++;
      }
    }
    pending ??= setTimeout(refresh, rankingDelay);
  }

  function refresh() {
    pending = undefined;
    const board = Array.from(viewers.values()).sort((a, b) => b.points - a.points);
    points.leaderboard = board;
    // Publish immutable snapshots at the same cadence as the leaderboard.
    // Only this connection is in scope. No creator history is available.
    analytics.summary = startedAt ? {
      creatorUniqueId: connection.activeCreator,
      startDay: systemDay(startedAt),
      endDay: systemDay(Date.now()),
      totals: { ...totals },
      days: Array.from(days, ([day, row]) => ({ day, ...row })),
      hours: Array.from(hours, ([hour, row]) => ({ hour, ...row })),
      topViewers: board.map(viewer => ({
        uniqueId: viewer.uniqueId, chats: viewer.totalChats, gifts: viewer.gifts, likes: viewer.totalLikes,
        diamonds: 0, shares: viewer.totalShares, lastSeen: Math.floor(viewer.lastSeen / 1000),
        // Match desktop viewer_daily quantities, including the final count of each gift streak.
        interactions: viewer.totalChats + viewer.gifts + viewer.totalLikes + viewer.totalShares,
      })).sort((a, b) => b.interactions - a.interactions || b.lastSeen - a.lastSeen),
      sessions: 1,
      sessionList: [{ startedAt: Math.floor(startedAt / 1000), endedAt: null, ...totals }],
      audience: { activeViewers: board.length, newViewers: 0 },
    } : null;
    const ranked = (viewer: ViewerRecord, index: number) => ({
      rank: index + 1, uniqueId: viewer.uniqueId, nickname: viewer.nickname || viewer.uniqueId,
      userId: viewer.uniqueId, delta: 0, score: viewer.points,
    });
    feed.topViewers = board.slice(0, 50).map(ranked);
    feed.likeLeaders = board.filter(v => v.totalLikes > 0).sort((a, b) => b.totalLikes - a.totalLikes)
      .slice(0, 50).map((v, i) => ({ ...ranked(v, i), score: v.totalLikes }));
  }
  // Keep only non-personal condition candidates for the current channel.
  const samples = reactive(new Map<string, Record<string, string | number>[]>());
  function remember(trigger: string, data: Record<string, string | number>) {
    const values = samples.get(trigger) ?? [];
    samples.set(trigger, [...values.slice(-31), data]);
  }
  function reset(account = false) {
    clearTimeout(pending);
    samples.clear();
    startedAt = 0;
    days.clear();
    hours.clear();
    Object.assign(totals, emptyTotals());
    viewers.clear();
    connection.status = 'disconnected';
    connection.activeCreator = '';
    feed.resetEvents();
    feed.setSession({}, 'session');
    refresh();
    if (account) {
      Object.assign(rates, initialRates);
      feed.setSearchQuery('');
      feed.setFilter('all');
      if (!feed.autoScroll) feed.handleToggleAutoScroll();
    }
  }
  function start(uniqueId: string, roomId: string) {
    startedAt = Date.now();
    connection.activeCreator = uniqueId;
    connection.status = 'connected';
    feed.setSession({ uniqueId, roomId }, 'session');
  }
  function push(roomId: string, event: WebLiveEvent, bonus = 0): boolean {
    if (connection.status !== 'connected') return false;
    if (event.type === 'roomUser') {
      feed.liveViewers = event.viewerCount;
      record(Date.now(), event.type, event.viewerCount);
      return false;
    }
    // A streak can reuse the same ID for every packet. Only its final count is authoritative.
    if (event.type === 'gift' && event.streakable && !event.repeatEnd) return false;
    const { uniqueId, nickname } = event.user;
    const name = event.type === 'social' ? (event.action === 1 ? 'follow' : 'share')
      : event.type === 'member' ? 'join' : event.type;
    const count = event.type === 'gift' ? event.repeatCount
      : event.type === 'like' ? event.likeCount : 1;
    if (count <= 0) return false;
    const now = Date.now();
    const previous = viewers.get(uniqueId) ?? {
      uniqueId, firstSeen: now, points: 0, isSubscriber: false,
      totalLikes: 0, totalCoins: 0, totalChats: 0, totalShares: 0, gifts: 0,
    };
    const regular = name !== 'subscription' && name !== 'redemption';
    const rate = regular ? Number(rates[name]) : 0;
    const delta = (Number.isSafeInteger(rate) && rate > 0 && rate <= 10000 ? rate * count : 0) + bonus;
    const total = previous.points + delta;
    const level = Math.floor(total / points.pointsConfig.pointsPerLevel);
    const likes = previous.totalLikes + (event.type === 'like' ? count : 0);
    const row: UiEvent = {
      ...(roomId.startsWith('kick:') ? { platform: 'provider:' + KICK_PROVIDER_ID } : {}),
      kind: event.type === 'redemption' ? 'room_notice' : event.type === 'subscription' ? 'subscribe' : event.type,
      roomId, author: uniqueId, nickname, msgId: event.msgId, creatorId: connection.activeCreator,
      text: 'comment' in event ? event.comment ?? '' : '', i18nKey: regular ? labels[name] : name, points: total, pointsDelta: delta, level,
    };
    if (event.type === 'like') Object.assign(row, { likeUserTotal: likes, likeCount: count, likeViewerKey: uniqueId });
    if (event.type === 'gift') row.giftDetails = {
      name: event.giftName, count: event.repeatCount, diamonds: 0,
      streakable: event.streakable, repeatEnd: event.repeatEnd,
    };
    if (event.type === 'gift' && event.giftAmount) {
      row.i18nKey = 'platformGiftSent';
      row.i18nParams = { amount: event.giftAmount, unit: 'KICKs', comment: row.text };
    }
    if (event.type === 'redemption') {
      // Relays may reuse the redemption ID across approval transitions.
      row.msgId = event.status + ':' + event.msgId;
      row.text = [event.rewardTitle, event.comment].filter(Boolean).join(' · ');
      row.i18nParams = { title: event.rewardTitle, cost: event.cost, status: event.status, comment: event.comment };
    }
    if (event.type === 'subscription') {
      row.i18nParams = { kind: event.subscriptionKind, count: event.memberCount, months: event.months ?? 0 };
    }
    if (!feed.pushFeedEvent(row)) return false;
    if (event.type === 'redemption') remember('live.room_notice', { content: event.rewardTitle, cost: event.cost });
    if (event.type === 'gift') remember('live.gift', {
      repeatCount: event.repeatCount, ...(event.giftAmount ? { giftAmount: event.giftAmount } : {}),
    });
    if (event.type === 'subscription') remember('live.subscription', {
      memberCount: event.memberCount, ...(event.months ? { months: event.months } : {}),
    });
    if (regular) record(now, name, count);
    else pending ??= setTimeout(refresh, rankingDelay);
    if (viewers.size >= maxParticipants && !viewers.has(uniqueId)) {
      const oldest = viewers.keys().next().value;
      if (oldest) viewers.delete(oldest);
    }
    viewers.delete(uniqueId);
    viewers.set(uniqueId, {
      ...previous, nickname, lastSeen: now, points: total, level, totalLikes: likes,
      totalChats: previous.totalChats + Number(name === 'chat'), totalShares: previous.totalShares + Number(name === 'share'),
      gifts: previous.gifts + (name === 'gift' ? count : 0),
    });
    return true;
  }
  return { connection, feed, points, analytics, rates, samples, start, push, reset };
}
