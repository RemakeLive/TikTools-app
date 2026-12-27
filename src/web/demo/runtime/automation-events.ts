import { EVENT_CATALOG } from '@automation/contracts/events.ts';
import { recordOutcome } from '@automation/behavior/filter-simulation.ts';
import type { LiveEvent } from '@automation/behavior/types.ts';
import type { AutomationEvent } from '@automation/types.ts';
import { isJsonObject } from '@shared/json.ts';
import { TIKTOK_PROVIDER_ID } from '@/entities/connection/model/provider-manager.ts';
import { demoGifts } from '../fixtures/audience.ts';
import { DemoRpcError } from './transport.ts';

const liveTopics = new Map<string, typeof EVENT_CATALOG[number]>();
for (const entry of EVENT_CATALOG) {
  if (!entry.v1 || !entry.legacyId) continue;
  liveTopics.set(entry.id, entry);
  liveTopics.set(entry.legacyId, entry);
}

export function liveTopic(trigger: string) {
  return liveTopics.get(trigger);
}

// One canonical observation can match several rules. Only a historical rule
// sees its old type, and only for an explicitly native provider.
export function matchDemoRule(rule: LiveEvent, input: AutomationEvent) {
  let event = input;
  if (rule.trigger !== input.type) {
    const topic = liveTopic(rule.trigger);
    if (topic?.legacyId !== rule.trigger || topic.id !== input.type || input.platform !== TIKTOK_PROVIDER_ID) return;
    event = { ...input, type: topic.legacyId };
  }
  const outcome = recordOutcome(rule, event);
  if (outcome.matched) return { event, captures: outcome.captures };
}

export function customInput(trigger: string, input: unknown, id: string, timestamp: number): AutomationEvent {
  if (!isJsonObject(input) || input.data === undefined || new TextEncoder().encode(JSON.stringify(input)).length > 8192) {
    throw new DemoRpcError('invalid_params', 'Expected a bounded custom event with data.');
  }
  const topic = liveTopic(trigger);
  const legacy = topic?.legacyId === trigger;
  if (legacy && input.platform != null && input.platform !== TIKTOK_PROVIDER_ID) {
    throw new DemoRpcError('invalid_params', 'A historical trigger cannot represent another provider.');
  }
  const { user } = input;
  if (user != null && (!isJsonObject(user) || ['uniqueId', 'nickname'].some(key =>
    user[key] != null && typeof user[key] !== 'string'))) {
    throw new DemoRpcError('invalid_params', 'Invalid custom viewer.');
  }
  const type = EVENT_CATALOG.find(entry => entry.id === trigger)?.id ?? topic?.id;
  if (!type) throw new DemoRpcError('demo_unsupported', 'This trigger has no simulated event.');
  return { ...input, id, timestamp, type, data: input.data, ...(legacy ? { platform: TIKTOK_PROVIDER_ID } : {}) };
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
