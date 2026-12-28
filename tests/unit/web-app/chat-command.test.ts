import { expect, test, vi } from 'vitest';
import { ACTION_TYPE, EVENT_KIND, RPC, defined } from '@tests/shared/index.ts';
import { builtinConditionTemplatesFor } from '@automation/behavior/builtin-condition-templates.ts';
import { applyConditionTemplate } from '@automation/behavior/condition-templates.ts';
import type { LiveEvent } from '@automation/behavior/types.ts';
import { createHostedAutomation } from '@/web-app/hosted-automation.ts';
import { readRules, rulesId, rulesSchema, supportedEvent } from '@/web-app/hosted-rules.ts';

function commandRule(id: string): LiveEvent {
  const trigger = EVENT_KIND.liveChat;
  const template = defined(builtinConditionTemplatesFor(trigger).find(item => item.id === id));
  const filters = applyConditionTemplate(template, { command: '!hello', prefix: '/' });
  return {
    id, schemaVersion: 1, name: id, enabled: true, trigger, filters, cooldownMs: 0,
    cooldownScope: 'global', runMode: 'all', actionIds: ['log'],
  };
}

test('web command templates are supported only for public chat', () => {
  for (const id of ['chatCommand', 'anyChatCommand', 'chatCommandPrefix', 'chatCommandArgs']) {
    const rule = commandRule(id);
    expect(supportedEvent(rule)).toBe(true);
    expect(supportedEvent({ ...rule, trigger: EVENT_KIND.liveGift })).toBe(false);
  }
});

test('the web host derives live command fields, pins only synthetic previews and ignores pasted command fields', async () => {
  const workspace = readRules();
  const record = commandRule('chatCommand');
  workspace.events.push(record);
  workspace.actions.push({
    schemaVersion: 2, id: 'log', name: 'Log', enabled: true, typeId: ACTION_TYPE.coreLog,
    config: { message: '{{event.data.prefix}}{{event.data.command}} {{event.data.args}}' },
  });
  const notify = vi.fn();
  const host = createHostedAutomation({
    record: { id: rulesId, revision: 1, document: { schema: rulesSchema, workspace } },
    publish: vi.fn(), saved: vi.fn(), notify, message: key => key, backend: { putDocument: vi.fn() },
  });
  try {
    const chat = { type: 'chat', isHistory: false, user: { uniqueId: 'ana', nickname: 'Ana' } } as const;
    host.observe('room', 'channel', { ...chat, msgId: '1', comment: '!helloworld' });
    host.observe('room', 'channel', { ...chat, msgId: '2', comment: '!HELLO Ana' });
    const runs = await host.request(RPC.automationRuns, {});
    expect(runs.result).toMatchObject({ runs: [{ summary: '!hello Ana' }] });

    const params = { kind: 'event', record };
    const sample = await host.request(RPC.automationTest, params);
    expect(sample.result).toMatchObject({ draftMatched: true, eventData: { comment: '!hello', command: 'hello' } });
    const slash = await host.request(RPC.automationTest, { ...params, record: commandRule('chatCommandPrefix') });
    expect(slash.result).toMatchObject({ draftMatched: true, eventData: { comment: '/help' } });
    const event = { data: { comment: '!HELLO Ada', command: 'forged', prefix: '/', args: 'spoof' } };
    const custom = await host.request(RPC.automationFire, { ...params, event });
    expect(custom.result).toMatchObject({ draftMatched: true, summary: '!hello Ada', pinned: [] });
    expect(event.data.command).toBe('forged');
    const forged = { data: { comment: 'hi', prefix: '!', command: 'hello', args: 'spoof' } };
    const plain = await host.request(RPC.automationTest, { ...params, event: forged });
    expect(plain.result).toMatchObject({ draftMatched: false, pinned: [] });
    expect(plain.result).toHaveProperty('eventData', { comment: 'hi' });
  } finally {
    host.close();
  }
});
