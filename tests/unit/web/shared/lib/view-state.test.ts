import { afterEach, expect, test, vi } from 'vitest';

// Fake-timer tests restore real timers even when an assertion fails.
afterEach(() => {
  vi.useRealTimers();
});

// Bun's test runtime has no DOM: back localStorage with an
// in-memory map so the module's storage access works. The
// module only touches localStorage inside its functions, so
// installing the shim before the first call is enough.
const store = new Map<string, string>();
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: {
    getItem: (key: string): string | null =>
      store.has(key) ? (store.get(key) ?? null) : null,
    setItem: (key: string, value: string): void => {
      store.set(key, String(value));
    },
    removeItem: (key: string): void => {
      store.delete(key);
    },
    clear: (): void => {
      store.clear();
    },
  },
});

import { debounce, loadViewState, saveViewState } from '@/shared/lib/view-state.ts';
import { STORAGE_KEY } from '@tests/shared/index.ts';

const KEY = STORAGE_KEY.viewState;

function readStored(): Record<string, unknown> | null {
  const raw = localStorage.getItem(KEY);
  if (!raw) return null;
  const parsed: Record<string, unknown> = JSON.parse(raw);
  return parsed;
}

test('save and load round-trips every section', () => {
  // Arrange: start from empty storage so the blob holds only the sections saved below
  localStorage.clear();
  // Act: each page saves its own section in a separate call, as it does during normal use
  saveViewState('tab', 'behavior');
  saveViewState('feed', {
    filter: 'gift',
    searchQuery: 'rose',
    autoScroll: false,
    scrollTop: 420,
  });
  saveViewState('behavior', {
    actionQuery: 'act',
    actionSort: 'name-desc',
    eventQuery: 'evt',
    eventSort: 'enabled',
    tab: 'actions',
    selected: 'action-1',
  });
  saveViewState('points', { searchQuery: 'alice', sortBy: 'level', sortDir: 'asc' });
  saveViewState('analytics', {
    range: 'custom',
    metric: 'gifts',
    tab: 'contributors',
    contributorQuery: 'bob',
    customStart: '2026-01-01',
    customEnd: '2026-01-31',
  });
  saveViewState('plugins', { view: 'plugins', catalog: 'browse', query: 'tts' });
  saveViewState('connections', {
    showCookie: true,
    openServers: { srv1: true, srv2: false },
  });
  saveViewState('aside', { open: true });

  // Assert: every section loads back field for field, so no page loses its saved view after a reload
  const state = loadViewState();
  expect(state.tab).toBe('behavior');
  expect(state.feed).toEqual({
    filter: 'gift',
    searchQuery: 'rose',
    autoScroll: false,
    scrollTop: 420,
  });
  expect(state.behavior).toEqual({
    actionQuery: 'act',
    actionSort: 'name-desc',
    eventQuery: 'evt',
    eventSort: 'enabled',
    tab: 'actions',
    selected: 'action-1',
  });
  expect(state.points).toEqual({ searchQuery: 'alice', sortBy: 'level', sortDir: 'asc' });
  expect(state.analytics).toEqual({
    range: 'custom',
    metric: 'gifts',
    tab: 'contributors',
    contributorQuery: 'bob',
    customStart: '2026-01-01',
    customEnd: '2026-01-31',
  });
  expect(state.plugins).toEqual({ view: 'plugins', catalog: 'browse', query: 'tts' });
  expect(state.connections).toEqual({
    showCookie: true,
    openServers: { srv1: true, srv2: false },
  });
  expect(state.aside).toEqual({ open: true });

  // Sections never clobber each other: the blob holds all of them.
  const stored = readStored();
  expect(stored?.['version']).toBe(1);
  expect(Object.keys(stored ?? {})).toHaveLength(9);
});

test('empty storage and corrupt JSON load as empty state', () => {
  localStorage.clear();
  expect(loadViewState()).toEqual({});

  localStorage.setItem(KEY, 'not json{');
  expect(loadViewState()).toEqual({});

  localStorage.setItem(KEY, '"a string"');
  expect(loadViewState()).toEqual({});
});

test('version mismatch discards the blob', () => {
  localStorage.clear();
  localStorage.setItem(KEY, JSON.stringify({ version: 999, tab: 'points' }));
  expect(loadViewState()).toEqual({});
});

test('invalid values fall back per field, valid siblings survive', () => {
  localStorage.clear();
  // Deliberately ill-typed: the blob is user-writable storage, so
  // the loader must reject each bad field on its own.
  localStorage.setItem(
    KEY,
    JSON.stringify({
      version: 1,
      feed: { filter: 'nope', searchQuery: 42, autoScroll: 'yes', scrollTop: -50 },
    }),
  );
  expect(loadViewState().feed).toBeUndefined();

  saveViewState('feed', { filter: 'chat', scrollTop: 100 });
  expect(loadViewState().feed).toEqual({ filter: 'chat', scrollTop: 100 });
});

test('scrollTop clamps to the documented bounds', () => {
  localStorage.clear();
  saveViewState('feed', { scrollTop: 1e9 });
  expect(loadViewState().feed?.scrollTop).toBe(10_000_000);

  saveViewState('feed', { scrollTop: 1.5 });
  expect(loadViewState().feed?.scrollTop).toBe(2);
});

test('strings are capped at 256 characters', () => {
  localStorage.clear();
  saveViewState('plugins', { query: 'x'.repeat(500) });
  expect(loadViewState().plugins?.query).toHaveLength(256);
});

test('tab accepts builtins and well-formed plugin pages only', () => {
  localStorage.clear();
  localStorage.setItem(KEY, JSON.stringify({ version: 1, tab: 'widgets', widgets: { selectedKind: 'chat' } }));
  expect(loadViewState().tab).toBeUndefined();
  saveViewState('tab', 'feed');
  expect(loadViewState().tab).toBe('feed');
  expect(readStored()?.widgets).toEqual({ selectedKind: 'chat' });

  saveViewState('tab', 'plugin:my-plugin:settings');
  expect(loadViewState().tab).toBe('plugin:my-plugin:settings');

  saveViewState('tab', 'not a tab');
  expect(loadViewState().tab).toBeUndefined();

  saveViewState('tab', 'x'.repeat(200));
  expect(loadViewState().tab).toBeUndefined();
});

test('openServers keeps only boolean entries within the cap', () => {
  localStorage.clear();
  const openServers: Record<string, unknown> = {};
  for (let index = 0; index < 80; index += 1) openServers[`srv${index}`] = index % 2 === 0;
  openServers['bad'] = 'yes';
  localStorage.setItem(KEY, JSON.stringify({ version: 1, connections: { showCookie: false, openServers } }));
  const restored = loadViewState().connections?.openServers ?? {};
  expect(Object.keys(restored)).toHaveLength(64);
  expect(restored['bad']).toBeUndefined();
});

test('debounce coalesces rapid calls into one', () => {
  vi.useFakeTimers();
  let calls = 0;
  const save = debounce(() => {
    calls += 1;
  }, 20);
  save();
  save();
  save();
  expect(calls).toBe(0);
  vi.advanceTimersByTime(45);
  vi.useRealTimers();
  expect(calls).toBe(1);
});

test('cancelled debounce releases pending callback', () => {
  vi.useFakeTimers();
  let calls = 0;
  const callback = debounce(() => { calls += 1; }, 1);
  callback();
  callback.cancel();
  vi.advanceTimersByTime(5);
  vi.useRealTimers();
  expect(calls).toBe(0);
});

test('feed presentation validates individual boolean preferences and preserves other sections', () => {
  localStorage.clear();
  localStorage.setItem(KEY, JSON.stringify({version:1, aside:{open:true},feedPresentation:{inline:true,compact:false,icons:'no',alwaysTime:0,dividers:true}}));
  expect(loadViewState().feedPresentation).toEqual({inline:true,compact:false,dividers:true});
  saveViewState('feedPresentation',{inline:false,compact:true,dividers:false,icons:false,alwaysTime:true});
  expect(loadViewState().feedPresentation).toEqual({inline:false,compact:true,dividers:false,icons:false,alwaysTime:true});
  expect(loadViewState().aside).toEqual({open:true});
});
