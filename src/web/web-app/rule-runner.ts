import { alertTarget } from './stage-target.ts';
import { overlayAction } from '@tiktools/overlay-sdk';
import { messageLimit } from '@tiktools/stage-alerts';
import type { BehaviorRun, LiveAction, LiveEvent } from '@automation/behavior/types.ts';
import { actionMessages } from './browser-actions.ts';
import { bonusId, moderationId, speechId, validModerationRule } from './browser-action-ids.ts';
import { canRun } from './inference-plugins.ts';
import { speechQueue } from './speech-queue.ts';
import { planEvent } from './rule-plan.ts';
import { applyChatCommandFields } from '@automation/behavior/chat-command.ts';
import { renderTemplate } from '@automation/behavior/templates.ts';
import { relaySample } from './relay-fields.ts';
import { KICK_PROVIDER_ID } from './api/discovery.ts';
import { TIKTOK_PROVIDER_ID } from '@automation/live-topics.ts';
import type { AutomationEvent } from '@automation/types.ts';
import { isJsonObject } from '@shared/json.ts';
import { ControlCallError } from '@/shared/api/control-client.ts';
import { variableText } from '@/entities/runtime-global/lib/runtime-variable.ts';
import type { WebLiveEvent } from './api/live-client.ts';
import type { StageSignal } from './stage-live.ts';
import { hasDestination, supportedAction, supportedEvent, type HostedExtensions, type HostedRules } from './hosted-rules.ts';
import { isHostedTrigger } from './triggers.ts';

export type PublishAlert = (id: string, payload: StageSignal, abort: AbortSignal) => Promise<void>;

export function createRuleRunner(read: () => HostedRules, publish: PublishAlert, report: (run: BehaviorRun) => void,
  extensions?: HostedExtensions) {
  const runs: BehaviorRun[] = [];
  const cooldown = new Map<string, number>();
  // Reconnect clears the feed, but replayed IDs must not trigger effects a second time.
  const seen = new Map<string, number>();
  let connection = 0;
  let session = new AbortController();
  let speech = new AbortController();
  let speak = speechQueue(extensions);
  let pending = 0;
  let sequence = 0;

  async function execute(action: LiveAction, event: AutomationEvent, source: 'sample' | 'custom' | 'live',
    rule?: LiveEvent, captures?: Record<string, string>, effects = source === 'live'): Promise<BehaviorRun> {
    if (!canRun(action.typeId, extensions)) throw new ControlCallError('capability_unavailable', 'Plugin not installed.');
    const start = Date.now();
    const { variables, stage } = read();
    const { signal } = action.typeId === speechId ? speech : session;
    const overlay = action.typeId === overlayAction;
    const copy = actionMessages(document.documentElement.lang);
    const template = String(action.config.text ?? action.config.message ?? '');
    let summary = renderTemplate(template, event, captures, path => {
      if (!path.startsWith('globals.')) return;
      const key = path.slice(8);
      const value = Object.hasOwn(variables, key) ? variables[key] : undefined;
      return value ? variableText(value) : '';
    }).slice(0, 2000);
    let error: string | undefined;
    if (action.typeId === speechId) {
      summary = Array.from(summary).slice(0, 240).join('');
      if (effects) error = await speak(summary, signal, document.documentElement.lang);
    } else if (action.typeId === moderationId) {
      summary = action.config.mode === 'hide' ? copy.hide : copy.mute;
    } else if (action.typeId === bonusId) {
      summary = '+' + action.config.amount;
    } else if (overlay) {
      const target = String(action.config.document);
      if (!hasDestination(action, stage, extensions) || !summary.trim() || summary.length > messageLimit || (effects && pending >= 3)) {
        error = 'Check that the selected overlay is installed and the message fits.';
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

  function observe(roomId: string, creator: string, input: WebLiveEvent, admit?: (bonus: number) => boolean) {
    if (input.type === 'roomUser' || input.isHistory || !input.msgId || input.msgId === '0'
      || (input.type === 'like' && !input.likeCount)
      || (input.type === 'gift' && (!input.repeatCount || (input.streakable && !input.repeatEnd)))) return;
    // Approval transitions are visible, but only an accepted redemption can run rules.
    if (input.type === 'redemption' && input.status !== 'accepted') {
      admit?.(0);
      return;
    }
    const name = input.type === 'redemption' ? 'room_notice'
      : input.type === 'social' ? (input.action === 1 ? 'follow' : 'share')
      : input.type === 'member' ? 'join' : input.type;
    const type = 'live.' + name;
    const id = roomId + '/' + type + '/' + input.msgId;
    const previous = seen.get(id);
    if (!isHostedTrigger(type) || previous === connection) return;
    seen.delete(id);
    seen.set(id, connection);
    if (seen.size > 4096) seen.delete(seen.keys().next().value ?? '');
    const event: AutomationEvent = {
      id, type, timestamp: Date.now(), platform: roomId.startsWith('kick:') ? KICK_PROVIDER_ID : TIKTOK_PROVIDER_ID,
      creator: { roomId, uniqueId: creator },
      user: { ...input.user, secUid: '', avatarUrl: null, isModerator: null, isSubscriber: null, userId: null },
      data: { ...input, user: { ...input.user },
        ...(input.type === 'redemption' ? { content: input.rewardTitle } : {}),
        ...(input.type === 'like' ? { count: input.likeCount } : {}) },
    };
    applyChatCommandFields(event);
    const { actions, events } = read();
    const rules = events.filter(rule => rule.enabled);
    const available = actions.filter(action => canRun(action.typeId, extensions));
    const initial = planEvent(event, rules, actions, cooldown);
    function deliver(plan: typeof initial) {
      const routed = new Set<string>();
      if (previous !== undefined) {
        if (!plan.hidden) admit?.(0);
        return;
      }
      if (!plan.hidden && admit && !admit(plan.bonus)) return;
      plan.commitCooldowns();
      for (const match of plan.matches) {
        for (const action of match.actions) {
          if (action.typeId === overlayAction) routed.add(alertTarget(String(action.config.document)));
          void execute(action, event, 'live', match.rule, match.captures);
        }
      }
      // Returning no routes also prevents the separate Stage listener from receiving hidden text.
      return plan.hidden ? undefined : routed;
    }
    // Keep legacy filters closed until installation. Never send pending text to overlays or speech.
    if ((initial.hidden || initial.muted) && input.type === 'chat') {
      if (!canRun(moderationId, extensions)) return;
      const pending = Array.from(input.comment).length <= 220 ? extensions?.classify?.(input.comment) : undefined;
      if (pending) {
        const { signal } = speech;
        return pending.catch(() => undefined).then(verdict => {
          if (signal.aborted) return;
          // Recheck cooldowns after async work. Errors and overload retain the explicit filter.
          const candidates = verdict?.severity === 'low' ? available.filter(a => a.typeId !== moderationId) : available;
          return deliver(planEvent(event, rules, candidates, cooldown));
        });
      }
    }
    return deliver(available.length === actions.length ? initial : planEvent(event, rules, available, cooldown));
  }

  async function test(params: Record<string, unknown>, fire: boolean) {
    const row = params.record;
    const trigger = supportedEvent(row) ? row.trigger : params.trigger ?? 'live.chat';
    if (typeof trigger !== 'string' || !isHostedTrigger(trigger)) throw new ControlCallError('invalid_params', 'Unsupported trigger.');
    const source = params.event === undefined ? 'sample' : 'custom';
    const event: AutomationEvent = source === 'sample' ? relaySample(trigger, supportedEvent(row) ? row : undefined)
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
    const pinned = applyChatCommandFields(event, source === 'sample' && supportedEvent(row) ? row : undefined);
    if (!fire && params.kind === 'action' && supportedAction(row)) return execute(row, event, source);
    if (!supportedEvent(row)) throw new ControlCallError('invalid_params', 'Invalid rule.');
    const { actions, events } = read();
    if (!validModerationRule(row, actions)) throw new ControlCallError('invalid_params', actionMessages(document.documentElement.lang).requiresFilter);
    const saved = fire ? events.filter(r => r.id !== row.id && r.enabled) : [];
    const { matches } = planEvent(event, [row, ...saved], actions);
    if (matches.some(match => match.actions.some(action => !canRun(action.typeId, extensions)))) {
      throw new ControlCallError('capability_unavailable', 'Plugin not installed.');
    }
    const playSignal = speech.signal;
    const runSignal = session.signal;
    const results = await Promise.all(matches.flatMap(match => match.actions.map(action =>
      execute(action, event, source, match.rule, match.captures, fire))));
    if (runSignal.aborted || (playSignal.aborted && matches.some(m => m.actions.some(a => a.typeId === speechId)))) {
      throw new ControlCallError('cancelled', 'Automation cancelled.');
    }
    const error = !results.length ? 'No enabled action matched.' : results.find(run => run.error)?.error;
    return {
      id: 'test-' + ++sequence, at: Date.now(), actionName: row.name, durationMs: 0, trigger, eventName: trigger,
      error, status: error ? 'error' : 'ok', eventSource: source, test: true, pinned,
      logs: results.flatMap(item => item.logs), summary: error ?? results.map(item => item.summary).join(' · ').slice(0, 2000),
      draftMatched: matches.some(m => m.rule === row), matched: matches.length, eventData: event.data,
    };
  }

  function stopSpeech() {
    speech.abort();
    speech = new AbortController();
    speak = speechQueue(extensions);
  }

  function resetEffects() {
    session.abort();
    session = new AbortController();
    stopSpeech();
    cooldown.clear();
  }
  function disconnect() {
    connection++;
    resetEffects();
  }
  return { observe, runs, disconnect, resetEffects, stopSpeech, test };
}
