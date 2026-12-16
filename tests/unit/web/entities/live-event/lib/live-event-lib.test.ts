import { beforeEach, describe, expect, it } from 'vitest';
import type { DisplayEvent } from '@/types.ts';
import {
  clearEmoteImageFailures,
  emoteImageFailureCount,
  hasEmoteImageFailed,
  markEmoteImageFailed,
} from '../../../../../../src/web/entities/live-event/lib/emote-failures.ts';
import { EPHEMERAL_EVENT_MS, isEphemeralEvent, visibleEphemeralEvents } from '../../../../../../src/web/entities/live-event/lib/event-ephemeral.ts';
import { createFeedHistory } from '../../../../../../src/web/entities/live-event/lib/feed-history.ts';
import { displayEvent } from '../../../../support/display-event.ts';

// Merged by entity (see analytics-lib.test.ts): ephemeral window, feed
// history persistence and the emote failure cache share no state beyond
// the localStorage/cache clears in the hooks below.

const now = 1_000_000;

describe('ephemeral events', () => {
  it('treats likes and joins as reactions but keeps chat and gifts permanent', () => {
    expect(isEphemeralEvent(displayEvent({ kind: 'like' }))).toBe(true);
    expect(isEphemeralEvent(displayEvent({ kind: 'member', i18nKey: 'joinedLive' }))).toBe(true);
    expect(isEphemeralEvent(displayEvent({ kind: 'chat' }))).toBe(false);
    expect(isEphemeralEvent(displayEvent({ kind: 'gift' }))).toBe(false);
    expect(isEphemeralEvent(displayEvent({ kind: 'member' }))).toBe(false);
  });

  it('expires reactions after the display window and keeps only the latest ones', () => {
    const events: DisplayEvent[] = [
      displayEvent({ id: 1, kind: 'like', receivedAt: now - EPHEMERAL_EVENT_MS - 1 }),
      displayEvent({ id: 2, kind: 'member', i18nKey: 'joinedLive', receivedAt: now - 2_000 }),
      displayEvent({ id: 3, kind: 'like', receivedAt: now - 1_000 }),
      displayEvent({ id: 4, kind: 'chat', receivedAt: now - 500 }),
    ];
    expect(visibleEphemeralEvents(events, now).map((entry) => entry.id)).toEqual([2, 3]);
    expect(visibleEphemeralEvents(events, now, 1).map((entry) => entry.id)).toEqual([3]);
    expect(visibleEphemeralEvents(events, now + EPHEMERAL_EVENT_MS)).toEqual([]);
  });
});

describe('feed history', () => {
  beforeEach(() => localStorage.clear());

  const historyEvent = (id: number): DisplayEvent =>
    displayEvent({ id, text: `message ${id}` });

  it('saves and restores a scoped feed snapshot with its cursor and ids', () => {
    const history = createFeedHistory();
    const events = [historyEvent(1), { ...historyEvent(2), feedCursor: 42 }];
    history.save({ scope: '["luna","room-1"]', savedAt: Date.now(), events });
    const restored = history.load();
    expect(restored?.scope).toBe('["luna","room-1"]');
    expect(restored?.events.map((entry) => entry.id)).toEqual([1, 2]);
    expect(restored?.events[1]?.feedCursor).toBe(42);
  });

  it('ignores corrupt, stale and malformed snapshots', () => {
    const history = createFeedHistory();
    localStorage.setItem('tiktok-live-feed-history', '{broken');
    expect(history.load()).toBeNull();
    localStorage.setItem('tiktok-live-feed-history', JSON.stringify({ scope: '', savedAt: 0, events: [historyEvent(1)] }));
    expect(history.load()).toBeNull();
    localStorage.setItem('tiktok-live-feed-history', JSON.stringify({ scope: '', savedAt: Date.now(), events: [{ id: 'bad' }] }));
    expect(history.load()?.events).toEqual([]);
    history.clear();
    expect(history.load()).toBeNull();
  });
});

describe('emote image failure cache', () => {
  beforeEach(() => clearEmoteImageFailures());

  it('remembers a failed URL so it is never requested twice', () => {
    const url = 'https://cdn.example.com/a.webp';
    expect(hasEmoteImageFailed(url)).toBe(false);
    markEmoteImageFailed(url);
    expect(hasEmoteImageFailed(url)).toBe(true);
  });

  it('counts a failed emote image once however many times it is reported', () => {
    markEmoteImageFailed('https://cdn.example.com/a.webp');
    markEmoteImageFailed('https://cdn.example.com/a.webp');
    expect(emoteImageFailureCount()).toBe(1);
  });

  it('evicts oldest entries so the set stays bounded', () => {
    for (let index = 0; index < 300; index += 1) {
      markEmoteImageFailed(`https://cdn.example.com/${index}.webp`);
    }
    expect(emoteImageFailureCount()).toBeLessThanOrEqual(256);
    // The newest entries survive; the oldest were evicted.
    expect(hasEmoteImageFailed('https://cdn.example.com/299.webp')).toBe(true);
    expect(hasEmoteImageFailed('https://cdn.example.com/0.webp')).toBe(false);
  });

  it('clear drops every remembered failure', () => {
    markEmoteImageFailed('https://cdn.example.com/a.webp');
    clearEmoteImageFailures();
    expect(emoteImageFailureCount()).toBe(0);
    expect(hasEmoteImageFailed('https://cdn.example.com/a.webp')).toBe(false);
  });
});
