import { recordOutcome } from '@automation/behavior/filter-simulation.ts';
import type { LiveEvent } from '@automation/behavior/types.ts';
import type { AutomationEvent } from '@automation/types.ts';
import { isJsonObject } from '@shared/json.ts';
import { canonicalPreviewInput, liveTopic, TIKTOK_PROVIDER_ID } from '@automation/live-topics.ts';
import { demoGifts } from '../fixtures/audience.ts';
import { DemoRpcError } from './transport.ts';

export function compileDemoTrigger(trigger: string) {
  const topic = liveTopic(trigger);
  return {
    type: topic?.id ?? trigger,
    live: !!topic,
    nativeType: topic?.legacyId === trigger ? topic.legacyId : undefined,
  };
}

export function compileDemoRule(rule: LiveEvent) {
  return { rule, ...compileDemoTrigger(rule.trigger) };
}

export type DemoRule = ReturnType<typeof compileDemoRule>;

// Keep a single bucket per canonical type so interleaved historical and
// provider-independent rules still run in their original snapshot order.
export function indexDemoRules(rules: readonly LiveEvent[]) {
  const index = new Map<string, DemoRule[]>();
  for (const rule of rules) {
    if (!rule.enabled) continue;
    const candidate = compileDemoRule(rule);
    const bucket = index.get(candidate.type);
    if (bucket) bucket.push(candidate);
    else index.set(candidate.type, [candidate]);
  }
  return index;
}

export function matchDemoRule({ rule, type, nativeType }: DemoRule, input: AutomationEvent) {
  if (type !== input.type || (nativeType && input.platform !== TIKTOK_PROVIDER_ID)) return;
  // The historical spelling belongs only to this rule's filters and templates.
  const event = nativeType ? { ...input, type: nativeType } : input;
  const outcome = recordOutcome(rule, event);
  if (outcome.matched) return { event, captures: outcome.captures };
}

/** The demo host resolves the trigger against the active snapshot before building any input. */
export function customInput(trigger: AutomationEvent['type'], input: unknown, id: string, timestamp: number): AutomationEvent {
  if (!isJsonObject(input) || input.data === undefined || new TextEncoder().encode(JSON.stringify(input)).length > 8192) {
    throw new DemoRpcError('invalid_params', 'Expected a bounded custom event with data.');
  }
  const { user } = input;
  if (user != null && (!isJsonObject(user) || ['uniqueId', 'nickname'].some(key =>
    user[key] != null && typeof user[key] !== 'string'))) {
    throw new DemoRpcError('invalid_params', 'Invalid custom viewer.');
  }
  const event = canonicalPreviewInput({ ...input, id, timestamp, type: trigger, data: input.data });
  if (!event) throw new DemoRpcError('invalid_params', 'A historical trigger cannot represent another provider.');
  return event;
}

// Only shape fictional samples, never a replay or a custom event. Restrict
// writes to payload fields so a filter cannot manufacture a provider stamp.
export function pinSample(rule: LiveEvent, event: AutomationEvent): string[] {
  const pins: string[] = [];
  const fields = new Set<string>();
  for (const filter of [...(rule.anyOf?.[0] ?? []), ...rule.filters]) {
    const { operator } = filter;
    const value = operator === 'is-true' ? true : operator === 'is-false' ? false
      : operator === 'in' ? filter.values?.[0]
      : ['eq', 'starts-with', 'contains'].includes(operator) ? filter.values?.[0] ?? filter.value : undefined;
    if (typeof value !== 'string' && typeof value !== 'boolean') continue;
    const parts = filter.path.trim().replace(/^event\./, '').split('.');
    const field = parts.pop();
    if (!field || (parts[0] !== 'data' && parts[0] !== 'user')) continue;
    let target: unknown = event;
    for (const part of parts) {
      target = isJsonObject(target) && Object.hasOwn(target, part) ? target[part] : undefined;
    }
    if (!isJsonObject(target) || !Object.hasOwn(target, field)) continue;
    const previous = target[field];
    if (typeof previous === 'string' && typeof value === 'string') target[field] = value;
    else if (typeof previous === 'boolean' && [true, false, 'true', 'false', '1', '0'].includes(value)) {
      target[field] = value === true || value === 'true' || value === '1';
    } else if (typeof previous === 'number' && typeof value === 'string' && value.trim() && Number.isFinite(Number(value))) {
      target[field] = Number(value);
    } else continue;
    if (target === event.data) fields.add(field);
    pins.push(filter.path + "='" + value + "'");
  }
  const data = event.data;
  if (event.type === 'live.gift' && isJsonObject(data) && fields.has('giftName') !== fields.has('giftId')) {
    const gift = demoGifts.find(item => fields.has('giftId') ? item.id === data.giftId : item.name === data.giftName);
    if (gift) {
      data.giftId = gift.id;
      data.giftName = gift.name;
    }
  }
  return pins;
}
