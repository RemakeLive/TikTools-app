import type { AutomationEvent } from '../types.ts';
import type { LiveEvent } from './types.ts';
import { isJsonObject } from '@shared/json.ts';

// Mirror tiktools-contracts/src/chat_command.rs. The public relay only supplies
// the comment. Replays and pasted samples must never supply their own parse.
export const CHAT_COMMAND_PREFIXES: readonly string[] = ['!', '/', '-', '.', '$', '>', '?'];

export function parseChatCommand(comment: unknown) {
  if (typeof comment !== 'string') return;
  const prefix = comment.charAt(0);
  if (!CHAT_COMMAND_PREFIXES.includes(prefix)) return;
  const token = /^[\p{Alphabetic}\p{N}][^\p{White_Space}]*/u.exec(comment.slice(1))?.[0];
  if (!token) return;
  // White_Space matches Rust str::trim, including U+0085 and excluding U+FEFF.
  let start = 1 + token.length;
  let end = comment.length;
  while (start < end && /\p{White_Space}/u.test(comment.charAt(start))) start++;
  while (end > start && /\p{White_Space}/u.test(comment.charAt(end - 1))) end--;
  const args = comment.slice(start, end);
  return { prefix, command: token.toLowerCase(), args };
}

/** Only synthetic previews can shape their comment to exercise a command rule. */
function sampleCommand(rule: LiveEvent, original: unknown) {
  const parts: { prefix?: string; command?: string; args?: string } = {};
  const pinned: string[] = [];
  for (const filter of [...(rule.anyOf?.[0] ?? []), ...rule.filters]) {
    if (!['eq', 'eq-text', 'in', 'starts-with', 'contains'].includes(filter.operator)) continue;
    const value = filter.values?.[0] ?? filter.value;
    if (!value) continue;
    switch (filter.path) {
      case 'event.data.prefix': parts.prefix = value; break;
      case 'event.data.command': parts.command = value; break;
      case 'event.data.args': parts.args = value; break;
      default: continue;
    }
    pinned.push(filter.path + "='" + value + "'");
  }
  if (pinned.length) {
    const parsed = parseChatCommand(original);
    const prefix = parts.prefix ?? parsed?.prefix ?? '!';
    const command = parts.command ?? parsed?.command ?? 'help';
    const args = parts.args ?? parsed?.args;
    const comment = prefix + command + (args ? ' ' + args : '');
    return { comment, pinned };
  }
}

export function applyChatCommandFields(event: AutomationEvent, sampleRule?: LiveEvent): string[] {
  if (event.type !== 'live.chat' || !isJsonObject(event.data)) return [];
  const sample = sampleRule && sampleCommand(sampleRule, event.data.comment);
  const data = { ...event.data };
  if (sample) data.comment = sample.comment;
  delete data.command;
  delete data.prefix;
  delete data.args;
  event.data = Object.assign(data, parseChatCommand(data.comment));
  return sample?.pinned ?? [];
}
