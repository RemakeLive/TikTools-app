import { reactive } from 'vue';
import { useConnectionStore } from '@/entities/connection/model/connection-store.ts';
import { useLiveFeedStore } from '@/entities/live-event/model/live-feed-store.ts';
import { usePointsStore } from '@/entities/points/model/points-store.ts';
import type { UiEvent, ViewerRecord } from '@shared/messages.ts';
import type { WebLiveEvent } from './api/live-client.ts';

const initialRates = { chat: 1, gift: 10, follow: 5, share: 3, like: 0, join: 0 };
export type Activity = keyof typeof initialRates;
export const activities = Object.keys(initialRates).filter((key): key is Activity => key in initialRates);
const labels = {
  chat: 'chatMessage', gift: 'giftSent', join: 'joinedLive', like: 'likeSent',
  share: 'sharedLive', follow: 'followedCreator',
};
const maxParticipants = 5000;
const rankingDelay = 200;

export function useWebActivity() {
  const connection = useConnectionStore();
  const feed = useLiveFeedStore();
  const points = usePointsStore();
  const viewers = new Map<string, ViewerRecord>();
  const totals = reactive({ chat: 0, gift: 0, follow: 0, share: 0, like: 0, join: 0 });
  const rates = reactive({ ...initialRates });
  let pending: ReturnType<typeof setTimeout> | undefined;

  function refresh() {
    pending = undefined;
    const board = Array.from(viewers.values()).sort((a, b) => b.points - a.points);
    points.leaderboard = board;
    const ranked = (viewer: ViewerRecord, index: number) => ({
      rank: index + 1, uniqueId: viewer.uniqueId, nickname: viewer.nickname || viewer.uniqueId,
      userId: viewer.uniqueId, delta: 0, score: viewer.points,
    });
    feed.topViewers = board.slice(0, 50).map(ranked);
    feed.likeLeaders = board.filter(v => v.totalLikes > 0).sort((a, b) => b.totalLikes - a.totalLikes)
      .slice(0, 50).map((v, i) => ({ ...ranked(v, i), score: v.totalLikes }));
  }
  function reset(account = false) {
    clearTimeout(pending);
    viewers.clear();
    connection.status = 'disconnected';
    connection.activeCreator = '';
    feed.resetEvents();
    feed.setSession({});
    refresh();
    for (const name of activities) totals[name] = 0;
    if (account) {
      Object.assign(rates, initialRates);
      feed.setSearchQuery('');
      feed.setFilter('all');
      if (!feed.autoScroll) feed.handleToggleAutoScroll();
    }
  }
  function start(uniqueId: string, roomId: string) {
    connection.activeCreator = uniqueId;
    connection.status = 'connected';
    feed.setSession({ uniqueId, roomId });
  }
  function push(roomId: string, event: WebLiveEvent): boolean {
    if (connection.status !== 'connected') return false;
    if (event.type === 'roomUser') {
      feed.liveViewers = event.viewerCount;
      return false;
    }
    // A streak can reuse the same ID for every packet. Only its final count is authoritative.
    if (event.type === 'gift' && event.streakable && !event.repeatEnd) return false;
    const { uniqueId, nickname } = event.user;
    const name = event.type === 'social' ? (event.action === 1 ? 'follow' : 'share')
      : event.type === 'member' ? 'join' : event.type;
    const count = event.type === 'gift' ? event.repeatCount
      : event.type === 'like' ? event.likeCount : 1;
    const now = Date.now();
    const previous = viewers.get(uniqueId) ?? {
      uniqueId, firstSeen: now, points: 0, isSubscriber: false,
      totalLikes: 0, totalCoins: 0, totalChats: 0, totalShares: 0,
    };
    const rate = Number(rates[name]);
    const delta = Number.isSafeInteger(rate) && rate > 0 && rate <= 10000 ? rate * count : 0;
    const total = previous.points + delta;
    const level = Math.floor(total / points.pointsConfig.pointsPerLevel);
    const likes = previous.totalLikes + (event.type === 'like' ? count : 0);
    const row: UiEvent = {
      kind: event.type, roomId, author: uniqueId, nickname, msgId: event.msgId, creatorId: connection.activeCreator,
      text: event.type === 'chat' ? event.comment : '', i18nKey: labels[name], points: total, pointsDelta: delta, level,
    };
    if (event.type === 'like') Object.assign(row, { likeUserTotal: likes, likeCount: count, likeViewerKey: uniqueId });
    if (event.type === 'gift') row.giftDetails = {
      name: event.giftName, count: event.repeatCount, diamonds: 0,
      streakable: event.streakable, repeatEnd: event.repeatEnd,
    };
    if (!feed.pushFeedEvent(row)) return false;
    totals[name] += count;
    if (viewers.size >= maxParticipants && !viewers.has(uniqueId)) {
      const oldest = viewers.keys().next().value;
      if (oldest) viewers.delete(oldest);
    }
    viewers.delete(uniqueId);
    viewers.set(uniqueId, {
      ...previous, nickname, lastSeen: now, points: total, level, totalLikes: likes,
      totalChats: previous.totalChats + Number(name === 'chat'), totalShares: previous.totalShares + Number(name === 'share'),
    });
    pending ??= setTimeout(refresh, rankingDelay);
    return count > 0;
  }
  return { connection, feed, points, totals, rates, start, push, reset };
}
