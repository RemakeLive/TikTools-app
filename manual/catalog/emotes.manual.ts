import { describe, expect, test } from 'vitest';
import { EMOTE_CATALOG, EMOTE_CATALOG_VERSION } from '../../src/shared/emotes';
import pluginSource from '@catalog/sonicboom/ui/src/shared/tts/emote-catalog.ts?raw';

describe('catalog parity with the SonicBoom sanitizer', () => {
  const pluginIds = [...pluginSource.matchAll(/id:\s*'([^']+)'/g)]
    .flatMap((match) => (match[1] === undefined ? [] : [match[1]]))
    .sort();

  test('both catalogs list the same emote ids', () => {
    expect(pluginIds).toEqual(EMOTE_CATALOG.map((entry) => entry.id).sort());
  });

  test('both catalogs share a version', () => {
    const match = pluginSource.match(/EMOTE_CATALOG_VERSION\s*=\s*'([^']+)'/);
    expect(match?.[1]).toBe(EMOTE_CATALOG_VERSION);
  });
});
