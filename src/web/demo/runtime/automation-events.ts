import { recordOutcome } from '@automation/behavior/filter-simulation.ts';
import type { LiveEvent } from '@automation/behavior/types.ts';
import type { AutomationEvent } from '@automation/types.ts';
import { isJsonObject } from '@shared/json.ts';
import { isLegacyLiveTrigger } from '@automation/live-topics.ts';
import { demoGifts } from '../fixtures/audience.ts';
import { DemoRpcError } from './transport.ts';

export function requireCurrentTrigger(trigger: unknown) {
  if (typeof trigger === 'string' && isLegacyLiveTrigger(trigger)) {
    throw new DemoRpcError('invalid_params', 'Convert the historical LIVE trigger before using it in the demo.');
  }
}

// Keep snapshot order. Old records remain readable for migration only.
export function indexDemoRules(rules: readonly LiveEvent[]) {
  const index = new Map<string, LiveEvent[]>();
  for (const rule of rules) {
    if (!rule.enabled || isLegacyLiveTrigger(rule.trigger)) continue;
    const bucket = index.get(rule.trigger);
    if (bucket) bucket.push(rule);
    else index.set(rule.trigger, [rule]);
  }
  return index;
}

export function matchDemoRule(rule: LiveEvent, event: AutomationEvent) {
  if (rule.trigger !== event.type || isLegacyLiveTrigger(event.type)) return;
  const outcome = recordOutcome(rule, event);
  if (outcome.matched) return { event, captures: outcome.captures };
}

/** The demo host resolves the trigger against the active snapshot before building any input. */
export function customInput(trigger: AutomationEvent['type'], input: unknown, id: string, timestamp: number): AutomationEvent {
  requireCurrentTrigger(trigger);
  if (!isJsonObject(input) || input.data === undefined || new TextEncoder().encode(JSON.stringify(input)).length > 8192) {
    throw new DemoRpcError('invalid_params', 'Expected a bounded custom event with data.');
  }
  const { user } = input;
  if (user != null && (!isJsonObject(user) || ['uniqueId', 'nickname'].some(key =>
    user[key] != null && typeof user[key] !== 'string'))) {
    throw new DemoRpcError('invalid_params', 'Invalid custom viewer.');
  }
  requireCurrentTrigger(input.type);
  return { ...input, id, timestamp, type: trigger, data: input.data };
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
