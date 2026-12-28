import { manifests } from '@tiktools/browser-inference/models';
import type { LiveAction, LiveEvent } from '@automation/behavior/types.ts';

export const speechId = manifests.speech.webAction;
export const moderationId = manifests.moderation.webAction;
export const bonusId = 'web.bonus';

function nonblank(value: string): boolean {
  return /[^\p{White_Space}\uFEFF]/u.test(value);
}

export function validSpeechText(text: unknown): text is string {
  return typeof text === 'string' && nonblank(text) && !text.includes('\0') && Array.from(text).length <= 512;
}

export function validModerationRule(rule: LiveEvent, actions: readonly LiveAction[]): boolean {
  if (!actions.some(action => action.typeId === moderationId && rule.actionIds.includes(action.id))) return true;
  const conditions = [...rule.filters, ...(rule.anyOf ?? []).flat()];
  return rule.trigger === 'live.chat' && rule.runMode === 'all' && rule.cooldownMs === 0 &&
    conditions.length > 0 && conditions.every(({ operator, value, values }) => {
      if (operator === 'is-true' || operator === 'is-false') return false;
      const operands = values ?? (operator === 'in' ? [] : [value]);
      return operands.length > 0 && operands.every(nonblank);
    });
}
