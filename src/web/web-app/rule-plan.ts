import type { LiveAction, LiveEvent } from '@automation/behavior/types.ts';
import type { AutomationEvent } from '@automation/types.ts';
import { recordOutcome } from '@automation/behavior/filter-simulation.ts';
import { bonusId, moderationId, speechId, validModerationRule } from './browser-action-ids.ts';
import { supportedEvent } from './hosted-rules.ts';

type Match = {
  rule: LiveEvent;
  actions: LiveAction[];
  captures?: Record<string, string>;
  cooldownKey?: string;
};

/** Plan all matches before admitting a comment. A later moderation rule must
 * protect the feed, speech and alerts regardless of the order of the rules. */
export function planEvent(event: AutomationEvent, rules: LiveEvent[], actions: LiveAction[], cooldown?: Map<string, number>) {
  const matches: Match[] = [];
  const enabled = new Map(actions.filter(action => action.enabled).map(action => [action.id, action]));
  let hidden = false;
  let muted = false;
  for (const rule of rules) {
    if (rule.trigger !== event.type || !supportedEvent(rule) || !validModerationRule(rule, actions)) continue;
    const outcome = recordOutcome(rule, event);
    if (!outcome.matched) continue;
    let cooldownKey: string | undefined;
    if (cooldown && rule.cooldownMs > 0) {
      cooldownKey = JSON.stringify([rule.id, rule.cooldownScope === 'user' ? event.user?.uniqueId : '']);
      if ((cooldown.get(cooldownKey) ?? 0) > event.timestamp) continue;
    }
    const available = [...new Set(rule.actionIds)].flatMap(id => enabled.get(id) ?? []);
    const index = Math.floor(Math.random() * available.length);
    const selected = rule.runMode === 'random' ? available.slice(index, index + 1) : available;
    for (const action of selected) {
      if (action.typeId !== moderationId) continue;
      hidden ||= action.config.mode === 'hide';
      muted ||= action.config.mode === 'mute';
    }
    matches.push({ rule, actions: selected, captures: outcome.captures, cooldownKey });
  }
  let bonus = 0;
  for (const match of matches) {
    if (hidden) match.actions = match.actions.filter(a => a.typeId === moderationId && a.config.mode === 'hide');
    else if (muted) match.actions = match.actions.filter(a => a.typeId !== speechId);
    for (const action of match.actions) {
      if (action.typeId === bonusId) bonus += Number(action.config.amount);
    }
  }
  function commitCooldowns() {
    if (!cooldown) return;
    for (const { rule, actions, cooldownKey } of matches) {
      if (!cooldownKey || !actions.length) continue;
      cooldown.delete(cooldownKey);
      if (cooldown.size >= 5000) cooldown.delete(cooldown.keys().next().value ?? '');
      cooldown.set(cooldownKey, event.timestamp + rule.cooldownMs);
    }
  }
  return { hidden, muted, bonus, matches, commitCooldowns };
}
