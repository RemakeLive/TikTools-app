import { TOPIC } from '../../../../../shared/index.ts';
import { callbacks, createControl, describe, expect, it, createLiveFeedState } from '../../../../../../src/web/entities/live-event/model/testing/live-feed-fixture.ts';

describe('native sessions and independent providers', () => {
  it('uses snapshots from the connected room regardless of event order', () => {
    const bus = createControl();
    const feed = createLiveFeedState(bus.control, callbacks('system'));
    const stats = (roomId: string, viewers: number) => ({ creatorId: 'alice', roomId, viewers, totalUsers: viewers, topViewers: [] });
    try {
      bus.emit(TOPIC.liveConnected, { uniqueId: 'alice', roomId: 'a' });
      bus.emit('room.stats', stats('a', 10));
      expect(feed.liveViewers.value).toBe(10);
      bus.emit('room.stats', stats('b', 20));
      expect(feed.liveViewers.value).toBe(10);
      bus.emit(TOPIC.liveConnected, { uniqueId: 'alice', roomId: 'b' });
      expect(feed.liveViewers.value).toBe(20);
      bus.emit('room.stats', stats('a', 99));
      expect(feed.liveViewers.value).toBe(20);
      bus.emit(TOPIC.liveConnected, { uniqueId: 'alice', roomId: 'c' });
      expect(feed.liveViewers.value).toBe(0);
      bus.emit('room.stats', stats('c', 30));
      bus.emit(TOPIC.liveConnected, { uniqueId: 'alice', roomId: 'c' });
      expect(feed.liveViewers.value).toBe(30);
    } finally {
      feed.dispose();
    }
  });
});
