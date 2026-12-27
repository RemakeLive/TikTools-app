import { describe, expect, it } from 'vitest';

import type { ProcessorStatusEntry, ProcessorStatusMetrics } from '@shared/messages.ts';
import { EVENT_CATALOG } from '@automation/contracts/events.ts';
import { TIKTOK_PROVIDER_ID } from '@/entities/connection/model/provider-manager.ts';
import { sampleEventForType } from '@automation/event-registry.ts';
import { processorMetricRows, processorPreviewEvent, processorStatusTone } from '@/entities/processor/lib/processors.ts';
import { EVENT_KIND } from '@tests/shared/index.ts';
import { isRecord, propertyOf } from '@tests/unit/support/json.ts';

const metrics: ProcessorStatusMetrics = {
  calls: 10,
  successes: 8,
  failures: 1,
  timeouts: 1,
  queueTimeouts: 4,
  skippedCircuitOpen: 2,
  skippedOverloaded: 3,
  averageLatencyMs: 12,
  maxLatencyMs: 120,
};

function entry(eventTypes: string[]): ProcessorStatusEntry {
  return {
    pluginId: 'textintel',
    processorId: 'textintel.analyze',
    eventTypes,
    timeoutMs: 250,
    priority: 0,
    status: 'ready',
    metrics,
  };
}

describe('processor panel helpers', () => {
  it('status tones reuse the plugin dot vocabulary', () => {
    expect(processorStatusTone('ready')).toBe('ok');
    expect(processorStatusTone('circuit-open')).toBe('error');
    expect(processorStatusTone('disabled')).toBe('off');
    expect(processorStatusTone('unavailable')).toBe('off');
    expect(processorStatusTone('degraded')).toBe('off');
  });

  it('metric rows cover every host counter in display order', () => {
    const rows = processorMetricRows(metrics);
    expect(rows.map((row) => row.key)).toEqual([
      'calls',
      'successes',
      'failures',
      'timeouts',
      'queueTimeouts',
      'skippedCircuitOpen',
      'skippedOverloaded',
      'averageLatencyMs',
      'maxLatencyMs',
    ]);
    expect(rows.find((row) => row.key === 'queueTimeouts')?.value).toBe('4');
    expect(rows.find((row) => row.key === 'skippedOverloaded')?.value).toBe('3');
    expect(rows.find((row) => row.key === 'averageLatencyMs')?.value).toBe('12 ms');
  });

  it('preview events follow the first subscription with a chat fallback', () => {
    expect(processorPreviewEvent(entry([EVENT_KIND.tiktokGift]))).toMatchObject({
      type: EVENT_KIND.liveGift, platform: TIKTOK_PROVIDER_ID, data: { giftName: 'Rose' },
    });
    const fallback = processorPreviewEvent(entry([]));
    expect(fallback.type).toBe(EVENT_KIND.liveChat);
    expect(typeof fallback.data).toBe('object');
    // Unknown plugin event types degrade to a minimal envelope.
    const unknown = processorPreviewEvent(entry(['plugin.unknown']));
    expect<string>(unknown.type).toBe('plugin.unknown');
    expect(unknown.id).toBe('sample-event');
  });

  it('projects all historical subscriptions to native LIVE samples without changing the manifest', () => {
    for (const { id, legacyId } of EVENT_CATALOG) {
      if (!legacyId) continue;
      const processor = entry([legacyId]);
      const sample = processorPreviewEvent(processor);
      expect(sample).toMatchObject({ type: id, platform: TIKTOK_PROVIDER_ID });
      expect(sample.data).toEqual(sampleEventForType(legacyId).data);
      expect(processor.eventTypes).toEqual([legacyId]);
    }
  });

  it('uses the canonical payload only for a matching provider or an explicit generic subscription', () => {
    const native = entry([EVENT_KIND.tiktokGift]);
    const both = entry([...native.eventTypes, EVENT_KIND.liveGift]);
    const gift = sampleEventForType(EVENT_KIND.liveGift);
    gift.id = 'live-id';
    expect(processorPreviewEvent(native, gift).id).not.toBe(gift.id);
    gift.platform = TIKTOK_PROVIDER_ID;
    expect(processorPreviewEvent(native, gift).id).toBe(gift.id);
    gift.platform = 'other';
    expect(processorPreviewEvent(native, gift).id).not.toBe(gift.id);
    expect(processorPreviewEvent(both, gift)).toMatchObject({ id: gift.id, platform: gift.platform });
    const historical = { ...gift, type: EVENT_KIND.tiktokGift, platform: gift.platform };
    expect(processorPreviewEvent(both, historical).id).not.toBe(gift.id);
    expect(historical.platform).toBe('other');
  });

  it('preview events replay matching live data instead of the sample', () => {
    const live = sampleEventForType(EVENT_KIND.tiktokGift);
    if (!isRecord(live.data)) throw new Error('expected the sample gift data to be an object');
    live.data['giftName'] = 'Galaxy';
    const replay = processorPreviewEvent(entry([EVENT_KIND.tiktokGift]), live);
    expect(replay).toMatchObject({ type: EVENT_KIND.liveGift, platform: TIKTOK_PROVIDER_ID });
    expect(live.type).toBe(EVENT_KIND.tiktokGift);
    expect(propertyOf(replay.data, 'giftName')).toBe('Galaxy');
    // A mismatched live event degrades to the sample of the subscribed type.
    const chat = sampleEventForType(EVENT_KIND.tiktokChat);
    const fallback = processorPreviewEvent(entry([EVENT_KIND.tiktokGift]), chat);
    expect(propertyOf(fallback.data, 'giftName')).toBe('Rose');
  });
});
