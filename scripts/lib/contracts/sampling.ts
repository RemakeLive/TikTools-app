/** Representative sample values derived from the automation JSON Schema. */

import type { V1EventProfile } from './catalog.ts';
import { kindForSchema, resolveSchema, type JsonRecord, type Schema } from './schema.ts';

export function sampleForSchema(schema: Schema, root: JsonRecord): unknown {
  const resolved = resolveSchema(schema, root);
  if (typeof resolved === 'boolean') return resolved ? {} : null;
  if (resolved.enum?.length) return resolved.enum[0];
  if (resolved.anyOf || resolved.oneOf) {
    const variants = resolved.anyOf ?? resolved.oneOf ?? [];
    const nonNull = variants.find((variant) => kindForSchema(variant, root) !== 'null');
    return sampleForSchema(nonNull ?? variants[0] ?? true, root);
  }
  switch (Array.isArray(resolved.type) ? resolved.type.find((type) => type !== 'null') : resolved.type) {
    case 'string': return 'sample';
    case 'number':
    case 'integer': return 1;
    case 'boolean': return false;
    case 'array': return [];
    case 'object': {
      const result: JsonRecord = {};
      for (const [key, value] of Object.entries(resolved.properties ?? {})) {
        result[key] = sampleForSchema(value, root);
      }
      return result;
    }
    default: return {};
  }
}

export function sampleForField(
  name: string,
  schema: Schema,
  root: JsonRecord,
  profile?: V1EventProfile,
): unknown {
  switch (name) {
    case 'amount': return '1.00';
    case 'unit': return 'credits';
    case 'giftName': return profile?.legacy ? 'Rose' : 'Demo gift';
    case 'giftId': return profile?.legacy ? '5655' : 'demo-gift';
    case 'comment': return 'Hello there';
    case 'msgId': return '1';
    case 'method': return profile?.legacy ? 'WebcastSampleMessage' : profile?.id ?? 'sample';
    case 'emitType': return 'plugin.sample';
    // An initial emit starts with no nesting.
    case 'depth': return 0;
    // Generic gifts carry an amount and unit rather than diamonds. Keep the
    // V1 compatibility field at zero for the neutral event sample.
    case 'diamondCount':
      if (profile?.canonicalId === 'live.gift' && !profile.legacy) return 0;
      break;
    case 'repeatEnd':
      if (profile?.canonicalId === 'live.gift' && !profile.legacy) return true;
      break;
    // V1 social/member payloads keep their source-specific discriminator.
    case 'action': {
      switch (profile?.canonicalId) {
        case 'live.follow': return 1;
        case 'live.share': return profile.legacy ? 3 : 2;
        case 'live.repost': return 4;
        case 'live.social':
        case 'live.join': return 0;
        case 'live.subscription':
          if (!profile.legacy) return 3;
          break;
      }
      break;
    }
  }
  return sampleForSchema(schema, root);
}
