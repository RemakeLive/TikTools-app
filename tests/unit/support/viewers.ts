import type { AnalyticsTopViewer, ViewerRecord } from '../../../src/shared/messages.ts';

/** An analytics top-viewer row with zeroed counters; `patch` wins. */
export function analyticsTopViewer(patch: Partial<AnalyticsTopViewer> = {}): AnalyticsTopViewer {
  return {
    uniqueId: 'a',
    chats: 0,
    gifts: 0,
    diamonds: 0,
    likes: 0,
    shares: 0,
    interactions: 0,
    lastSeen: 0,
    ...patch,
  };
}

/** A points viewer record with zeroed totals at level 1; `overrides` win. */
export function viewerRecord(overrides: Partial<ViewerRecord> & { uniqueId: string }): ViewerRecord {
  return {
    points: 0,
    level: 1,
    isSubscriber: false,
    totalChats: 0,
    totalCoins: 0,
    totalLikes: 0,
    totalShares: 0,
    firstSeen: 0,
    lastSeen: 0,
    ...overrides,
  };
}
