import { describe, expect, it, vi } from 'vitest';
import { createDemoHost } from '@demo/runtime/host.ts';
import { createControlClient } from '@/shared/api/control-client.ts';
import { createDemoPlayback, type PlaybackState } from '@demo/playback.ts';
import { demoTourScenarios, demoTourUrl, isDemoTour } from '@demo/tours.ts';
import { demoParam } from '@demo/contract.ts';
import { demoLiveModeUrl, parseDemoOptions } from '@demo/scenarios.ts';
import { createDemoFixture } from './support/host.ts';
import { RPC } from '../../shared/index.ts';

/** Playback controls wired to a connection demo fixture. */
function fixture() {
  const demo = createDemoFixture('connection');
  const states: PlaybackState[] = [];
  const playback = createDemoPlayback(demo.host, demo.client, (state) => states.push(state));
  return {
    host: demo.host,
    client: demo.client,
    playback,
    states,
    dispose() {
      playback.dispose();
      demo.dispose();
    },
  };
}

describe('demo playback controls', () => {
  it('connects through RPC before the first visible event and pauses/resumes coherently', async () => {
    const f = fixture();
    try {
      await f.playback.play();
      expect(f.host.wasSuccessful(RPC.liveConnect)).toBe(true);
      expect(f.states.at(-1)).toEqual({ paused: false, busy: false, events: 1, status: 'playing' });
      await f.playback.play();
      f.playback.tick();
      expect(f.host.diagnostics().ticks).toBe(1);
      await f.playback.play();
      f.playback.tick();
      expect(f.states.at(-1)).toMatchObject({ events: 3, status: 'playing' });
    } finally { f.dispose(); }
  });
  it('Next event also connects and advances exactly once while remaining paused', async () => {
    const f = fixture();
    try {
      await Promise.all([f.playback.step(), f.playback.step()]);
      expect(f.host.diagnostics().ticks).toBe(1);
      expect(f.states.at(-1)).toEqual({ paused: true, busy: false, events: 1, status: 'paused' });
    } finally { f.dispose(); }
  });
  it('stops at the event bound and reports a disconnect instead of silently playing', async () => {
    const f = fixture();
    try {
      await f.playback.play();
      await f.client.call(RPC.liveDisconnect, {});
      f.playback.tick();
      expect(f.states.at(-1)).toMatchObject({ paused: true, status: 'disconnected' });
      await f.playback.play();
      for (let index = 0; index < 310; index++) {
        f.playback.tick();
        await Promise.resolve();
      }
      expect(f.states.at(-1)).toMatchObject({ events: 300, paused: true, status: 'limit' });
    } finally { f.dispose(); }
  });
  it('resumes a visitor-selected channel rather than replacing it with the default', async () => {
    const f = fixture();
    try {
      await f.client.call(RPC.liveConnect, { uniqueId: 'visitor_channel' });
      await f.client.call(RPC.liveDisconnect, {});
      await f.playback.play();
      expect(f.host.state.liveStatus).toMatchObject({ connected: true, uniqueId: 'visitor_channel' });
      expect(f.host.state.feedJournal?.[0]?.event.creatorId).toBe('visitor_channel');
    } finally { f.dispose(); }
  });
  it('never asks the live relay to connect during scripted playback', async () => {
    const host = createDemoHost('connection', 'en', { liveRelay: true });
    const client = createControlClient({ transport: host.transport });
    client.attach();
    const call = vi.spyOn(client, 'call');
    const playback = createDemoPlayback(host, client, () => {});
    try {
      await playback.play();
      await playback.step();
      playback.tick();
      expect(call).not.toHaveBeenCalled();
      expect(host.diagnostics().ticks).toBe(0);
    } finally {
      playback.dispose();
      client.detach();
      host.dispose();
    }
  });
  it('disposal during the connect handshake prevents events and late UI callbacks', async () => {
    const f = fixture();
    const pending = f.playback.play();
    f.playback.dispose();
    const count = f.states.length;
    await pending;
    f.playback.tick();
    expect(f.host.diagnostics().ticks).toBe(0);
    expect(f.states).toHaveLength(count);
    f.dispose();
  });
  it('does not emit a scripted event if its connection handshake is interrupted', async () => {
    const f = fixture();
    const controller = new AbortController();
    try {
      const pending = f.playback.step(controller.signal);
      controller.abort();
      await pending;
      expect(f.host.diagnostics().ticks).toBe(0);
      expect(f.states.at(-1)).toMatchObject({ paused: true, busy: false });
      await f.playback.step();
      expect(f.host.diagnostics().ticks).toBe(1);
    } finally { f.dispose(); }
  });

  it('keeps RPC errors visible and releases the busy state', async () => {
    const f = fixture();
    f.client.detach();
    try {
      await f.playback.play();
      expect(f.states.at(-1)).toMatchObject({ busy: false, paused: true, status: 'error' });
    } finally { f.dispose(); }
  });
});

it('only opts into frame sizing for an explicit framed request', () => {
  expect(parseDemoOptions('framed=1&fit=1').fit).toBe(true);
  expect(parseDemoOptions('framed=1').fit).toBe(false);
  expect(() => parseDemoOptions('fit=1')).toThrow();
  expect(() => parseDemoOptions('framed=1&fit=0')).toThrow();
});

it('each selectable walkthrough prepares the matching fixtures and preserves locale/instance/base', () => {
  for (const id of Object.keys(demoTourScenarios).filter(isDemoTour)) {
    const url = new URL(
      demoTourUrl('https://example.test/sub/demo/?locale=fr&instance=own&scenario=connection&route=/feed#/feed', id),
    );
    expect(url.pathname).toBe('/sub/demo/');
    expect(url.searchParams.get(demoParam.scenario)).toBe(demoTourScenarios[id]);
    expect(url.searchParams.get(demoParam.tour)).toBe(id);
    expect(url.searchParams.get(demoParam.locale)).toBe('fr');
    expect(url.searchParams.get(demoParam.instance)).toBe('own');
    expect(url.searchParams.has(demoParam.route)).toBe(false);
  }
});


it('switches between the real relay and fictional guides without invalid URLs', () => {
  const current = 'https://example.test/sub/demo/?locale=fr&instance=own&tour=connection#/connections';
  const live = new URL(demoLiveModeUrl(current, true));
  expect(parseDemoOptions(live.search)).toMatchObject({ live: true, tour: null, locale: 'fr', instance: 'own' });
  expect(live.hash).toBe('#/connections');
  const sample = new URL(demoLiveModeUrl(live.href, false));
  expect(parseDemoOptions(sample.search).live).toBe(false);
  for (const id of Object.keys(demoTourScenarios).filter(isDemoTour)) {
    const tour = new URL(demoTourUrl(live.href, id));
    expect(parseDemoOptions(tour.search)).toMatchObject({ live: false, tour: id, scenario: demoTourScenarios[id] });
  }
});
