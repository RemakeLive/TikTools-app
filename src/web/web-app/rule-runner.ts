import { alertTarget } from './stage-target.ts';
import { overlayAction } from '@tiktools/overlay-sdk';
import { messageLimit } from '@tiktools/stage-alerts';
import type { BehaviorRun, LiveAction, LiveEvent } from '@automation/behavior/types.ts';
import { recordOutcome } from '@automation/behavior/filter-simulation.ts';
import { renderTemplate } from '@automation/behavior/templates.ts';
import { sampleEventForType } from '@automation/event-registry.ts';
import { TIKTOK_PROVIDER_ID } from '@automation/live-topics.ts';
import type { AutomationEvent } from '@automation/types.ts';
import { isJsonObject } from '@shared/json.ts';
import { ControlCallError } from '@/shared/api/control-client.ts';
import { variableText } from '@/entities/runtime-global/lib/runtime-variable.ts';
import type { WebLiveEvent } from './api/live-client.ts';
import type { StageSignal } from './stage-live.ts';
import { supportedAction, supportedEvent, type HostedRules } from './hosted-rules.ts';
import { isHostedTrigger } from './triggers.ts';

export type PublishAlert = (id: string, payload: StageSignal, abort: AbortSignal) => Promise<void>;

export function createRuleRunner(read: () => HostedRules, publish: PublishAlert, report: (run: BehaviorRun) => void) {
  const runs: BehaviorRun[] = [];
  const cooldown = new Map<string, number>();
  const seen = new Set<string>();
  let session = new AbortController();
  let pending = 0;
  let sequence = 0;

  async function execute(action: LiveAction, event: AutomationEvent, source: 'sample' | 'custom' | 'live',
    rule?: LiveEvent, captures?: Record<string, string>, effects = source === 'live'): Promise<BehaviorRun> {
    const start = Date.now();
    const { variables, stage } = read();
    const { signal } = session;
    const overlay = action.typeId === overlayAction;
    const template = String(overlay ? action.config.text : action.config.message);
    const summary = renderTemplate(template, event, captures, path => {
      if (!path.startsWith('globals.')) return;
      const key = path.slice(8);
      const value = Object.hasOwn(variables, key) ? variables[key] : undefined;
      return value ? variableText(value) : '';
    }).slice(0, 2000);
    let error: string | undefined;
    if (overlay) {
      const target = String(action.config.document);
      if (!stage || !summary.trim() || summary.length > messageLimit || (effects && pending >= 3)) {
        error = 'Check that Stage Alerts is installed and the message fits the selected overlay.';
      } else if (effects) {
        pending++;
        try {
          await publish(alertTarget(target), {
            kind: source === 'live' ? 'alert' : 'test', text: summary,
            signal: event.type === 'live.gift' ? 'gift' : event.type === 'live.follow' ? 'follow' : 'chat',
          }, signal);
        } catch {
          error = 'The cloud overlay could not confirm the alert.';
        } finally {
          pending--;
        }
      }
    }
    const run: BehaviorRun = {
      id: 'web-' + ++sequence, at: start, eventId: rule?.id, eventName: rule?.name,
      actionId: action.id, actionName: action.name, status: error ? 'error' : 'ok', summary: error ?? summary,
      error, durationMs: Date.now() - start, test: source !== 'live', eventSource: source, logs: [error ?? summary],
    };
    if (!signal.aborted && !run.test) {
      runs.unshift(run);
      if (runs.length > 60) runs.pop();
      report(run);
    }
    return run;
  }

  function match(rule: LiveEvent, event: AutomationEvent, source: 'sample' | 'custom' | 'live', routed?: Set<string>, effects = source === 'live') {
    if (rule.trigger !== event.type || !supportedEvent(rule)) return;
    const outcome = recordOutcome(rule, event);
    if (!outcome.matched) return;
    if (source === 'live' && rule.cooldownMs > 0) {
      const key = JSON.stringify([rule.id, rule.cooldownScope === 'user' ? event.user?.uniqueId : '']);
      if ((cooldown.get(key) ?? 0) > event.timestamp) return;
      cooldown.delete(key);
      if (cooldown.size >= 5000) cooldown.delete(cooldown.keys().next().value ?? '');
      cooldown.set(key, event.timestamp + rule.cooldownMs);
    }
    const actions = rule.actionIds.flatMap(id => read().actions.filter(a => a.id === id && a.enabled));
    const index = Math.floor(Math.random() * actions.length);
    const selected = rule.runMode === 'random' ? actions.slice(index, index + 1) : actions;
    for (const action of selected) {
      if (action.typeId !== overlayAction) continue;
      const target = String(action.config.document);
      routed?.add(alertTarget(target));
    }
    return selected.map(action => execute(action, event, source, rule, outcome.captures, effects));
  }

  function observe(roomId: string, creator: string, input: WebLiveEvent) {
    if (input.type === 'roomUser' || input.isHistory || !input.msgId || input.msgId === '0'
      || (input.type === 'gift' && input.streakable && !input.repeatEnd)) return;
    const name = input.type === 'social' ? (input.action === 1 ? 'follow' : 'share')
      : input.type === 'member' ? 'join' : input.type;
    const type = 'live.' + name;
    const id = roomId + '/' + type + '/' + input.msgId;
    if (!isHostedTrigger(type) || seen.has(id)) return;
    seen.add(id);
    if (seen.size > 4096) seen.delete(seen.values().next().value ?? '');
    const event: AutomationEvent = {
      id, type, timestamp: Date.now(), platform: TIKTOK_PROVIDER_ID, creator: { roomId, uniqueId: creator },
      user: { ...input.user, secUid: '', avatarUrl: null, isModerator: null, isSubscriber: null, userId: null },
      data: { ...input, user: { ...input.user }, ...(input.type === 'like' ? { count: input.likeCount } : {}) },
    };
    const routed = new Set<string>();
    for (const rule of read().events) if (rule.enabled) match(rule, event, 'live', routed);
    return routed;
  }

  async function test(params: Record<string, unknown>, fire: boolean) {
    const row = params.record;
    const trigger = supportedEvent(row) ? row.trigger : params.trigger ?? 'live.chat';
    if (typeof trigger !== 'string' || !isHostedTrigger(trigger)) throw new ControlCallError('invalid_params', 'Unsupported trigger.');
    const source = params.event === undefined ? 'sample' : 'custom';
    const event: AutomationEvent = source === 'sample' ? sampleEventForType(trigger)
      : { id: crypto.randomUUID(), type: trigger, timestamp: Date.now(), data: {} };
    if (source === 'custom') {
      if (!isJsonObject(params.event) || !isJsonObject(params.event.data) ||
        (params.event.type !== undefined && params.event.type !== trigger)) throw new ControlCallError('invalid_params', 'Invalid event.');
      event.data = params.event.data;
      const user = params.event.user;
      if (isJsonObject(user)) {
        event.user = {
          uniqueId: typeof user.uniqueId === 'string' ? user.uniqueId : '',
          nickname: typeof user.nickname === 'string' ? user.nickname : '',
          secUid: '', avatarUrl: null, isModerator: null, isSubscriber: null, userId: null,
        };
      }
    }
    if (!fire && params.kind === 'action' && supportedAction(row)) return execute(row, event, source);
    if (!supportedEvent(row)) throw new ControlCallError('invalid_params', 'Invalid rule.');
    const draft = match(row, event, source, undefined, fire);
    const saved = fire ? read().events.filter(r => r.id !== row.id && r.enabled).map(r => match(r, event, source, undefined, true)) : [];
    const matched = [draft, ...saved].filter(group => group !== undefined);
    const results = await Promise.all(matched.flat());
    const error = !results.length ? 'No enabled action matched.' : results.find(run => run.error)?.error;
    return {
      id: 'test-' + ++sequence, at: Date.now(), actionName: row.name, durationMs: 0, trigger, eventName: trigger,
      error, status: error ? 'error' : 'ok', eventSource: source, test: true, pinned: [],
      logs: results.flatMap(item => item.logs), summary: error ?? results.map(item => item.summary).join(' · ').slice(0, 2000),
      draftMatched: !!draft, matched: matched.length, eventData: event.data,
    };
  }

  function disconnect() {
    session.abort();
    session = new AbortController();
    cooldown.clear();
  }
  return { observe, runs, disconnect, test };
}
