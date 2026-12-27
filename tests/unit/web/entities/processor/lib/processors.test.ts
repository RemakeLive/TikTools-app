import { describe, expect, it } from 'vitest';

import type { ProcessorStatusEntry, ProcessorStatusMetrics } from '@shared/messages.ts';
import { V1_LIVE_INPUTS } from '@automation/contracts/migrations/v1/catalog.generated.ts';
import { TIKTOK_PROVIDER_ID } from '@/entities/connection/model/provider-manager.ts';
import { sampleEventForType } from '@automation/event-registry.ts';
import { processorMetricRows, processorPreviewEvent, processorStatusTone } from '@/entities/processor/lib/processors.ts';
import { defined, EVENT_KIND } from '@tests/shared/index.ts';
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

  it('follows an explicit active subscription and falls back to chat only for a wildcard', () => {
    expect(processorPreviewEvent(entry([EVENT_KIND.liveGift]))).toMatchObject({
      type: EVENT_KIND.liveGift, data: { giftName: 'Demo gift' },
    });
    const fallback = defined(processorPreviewEvent(entry([])));
    expect(fallback.type).toBe(EVENT_KIND.liveChat);
    expect(typeof fallback.data).toBe('object');
    const unknown = defined(processorPreviewEvent(entry(['plugin.unknown'])));
    expect<string>(unknown.type).toBe('plugin.unknown');
    expect(unknown.id).toBe('sample-event');
  });

  it('never selects a retired name or replays one as a current event', () => {
    for (const { id, legacyId } of V1_LIVE_INPUTS) {
      const processor = entry([legacyId]);
      expect(processorPreviewEvent(processor)).toBeUndefined();
      expect(processor.eventTypes).toEqual([legacyId]);
      const mixed = entry([legacyId, id]);
      const retired = { ...sampleEventForType(id), id: 'old', type: legacyId, platform: TIKTOK_PROVIDER_ID };
      const sample = defined(processorPreviewEvent(mixed, retired));
      expect(sample.type).toBe(id);
      expect(sample.id).not.toBe(retired.id);
    }
  });

  it('replays matching current data and ignores unrelated chat', () => {
    const gift = sampleEventForType(EVENT_KIND.liveGift);
    if (!isRecord(gift.data)) throw new Error('expected the sample gift data to be an object');
    gift.data['giftName'] = 'Galaxy';
    const processor = entry([EVENT_KIND.tiktokGift, EVENT_KIND.liveGift]);
    const replay = defined(processorPreviewEvent(processor, gift));
    expect(propertyOf(replay.data, 'giftName')).toBe('Galaxy');
    const fallback = defined(processorPreviewEvent(processor, sampleEventForType(EVENT_KIND.liveChat)));
    expect(propertyOf(fallback.data, 'giftName')).toBe('Demo gift');
  });
});
