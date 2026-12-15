import { useConnection } from '@/entities/connection/model/connection-state.ts';
import { TOPIC } from '../../../../../shared/index.ts';
import { callbacks, createControl, describe, expect, it, createLiveFeedState } from '../../../../../../src/web/entities/live-event/model/testing/live-feed-fixture.ts';

describe('native sessions and independent providers', () => {
  it('restores an active room on status refresh without waiting for another connection event', async () => {
    const bus = createControl();
    const feed = createLiveFeedState(bus.control, callbacks('system'));
    const connection = useConnection(bus.control, { goFeed: () => {}, translate: (key) => key });
    bus.respond(() => ({ connected: true, uniqueId: 'alice', roomId: 'existing' }));
    const stats = { creatorId: 'alice', roomId: 'existing', viewers: 7, totalUsers: 10, topViewers: [] };
    try {
      const status = connection.refreshStatus(feed.setSession);
      bus.emit(TOPIC.roomStats, stats);
      await status;
      expect(feed.liveViewers.value).toBe(7);
      bus.emit(TOPIC.roomStats, { ...stats, viewers: 9 });
      expect(feed.liveViewers.value).toBe(9);

      const stale = connection.refreshStatus(feed.setSession);
      bus.emit(TOPIC.liveConnected, { uniqueId: 'alice', roomId: 'new' });
      await stale;
      bus.emit(TOPIC.roomStats, stats);
      expect(feed.liveViewers.value).toBe(0);
    } finally {
      connection.dispose();
      feed.dispose();
    }
  });

  it('uses snapshots from the connected room regardless of event order', () => {
    const bus = createControl();
    const feed = createLiveFeedState(bus.control, callbacks('system'));
    const stats = (roomId: string, viewers: number) => ({ creatorId: 'alice', roomId, viewers, totalUsers: viewers, topViewers: [] });
    try {
      bus.emit(TOPIC.liveConnected, { uniqueId: 'alice', roomId: 'a' });
      bus.emit(TOPIC.roomStats, stats('a', 10));
      expect(feed.liveViewers.value).toBe(10);
      bus.emit(TOPIC.roomStats, stats('b', 20));
      expect(feed.liveViewers.value).toBe(10);
      bus.emit(TOPIC.liveConnected, { uniqueId: 'alice', roomId: 'b' });
      expect(feed.liveViewers.value).toBe(20);
      bus.emit(TOPIC.roomStats, stats('a', 99));
      expect(feed.liveViewers.value).toBe(20);
      bus.emit(TOPIC.liveConnected, { uniqueId: 'alice', roomId: 'c' });
      expect(feed.liveViewers.value).toBe(0);
      bus.emit(TOPIC.roomStats, stats('c', 30));
      bus.emit(TOPIC.liveConnected, { uniqueId: 'alice', roomId: 'c' });
      expect(feed.liveViewers.value).toBe(30);
    } finally {
      feed.dispose();
    }
  });
});
