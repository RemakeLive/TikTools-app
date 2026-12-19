import { enableAutoUnmount, flushPromises } from '@vue/test-utils';
import { afterEach, describe, expect, test, vi } from 'vitest';

import type { PluginUiNode as PluginUiNodeContract } from '../../../../../src/plugin-ui/index.ts';
import { createPluginFormDrafts } from '@/entities/plugin/lib/plugin-ui-runtime.ts';
import type { PluginUiContext } from '@/entities/plugin/model/plugin-ui-context.ts';
import type { PluginActionOutcome } from '@/entities/plugin/model/plugins-state.ts';
import { mountWithPlugins } from '@/shared/lib/testing/mount.ts';
import PluginUiNode from '@/widgets/plugin-page/ui/PluginUiNode.vue';
import { defined, NODE_TYPE } from '../../../../shared/index.ts';

enableAutoUnmount(afterEach);

function outcome(actionType: string): PluginActionOutcome {
  return {
    actionType,
    ok: true,
    summary: 'Twitch: running (Connected to #room)',
    logs: [],
    durationMs: 1,
    result: {
      phase: 'connected',
      workerRunning: true,
      channel: 'room',
      message: 'Connected to #room',
      updatedAt: 1700000000000,
    },
  };
}

function context(
  execute: (actionType: string) => Promise<ReturnType<typeof outcome>> = (actionType) => Promise.resolve(outcome(actionType)),
): PluginUiContext {
  return {
    pluginId: 'tiktools.twitch',
    pluginName: 'Twitch Live',
    settings: {
      state: {
        schema: {
          type: 'object',
          properties: {
            channel: { type: 'string', title: { default: 'Twitch channel' } },
          },
        },
        uiHints: { fields: { channel: { placeholder: 'shroud' } } },
        values: {},
      },
      get() {},
      save() {},
    },
    options: { values: {}, errors: {}, selected: {}, get() {} },
    actions: { execute },
    connection: { test() {} },
    media: {},
    provisioning: {
      supported: false,
      importToken() {},
      provision() {},
    },
    local: { get: () => undefined, set() {} },
    customNodes: {},
    formDrafts: createPluginFormDrafts(),
  };
}

describe('PluginUiNode', () => {
  test('renders a settings form inside cards and groups consecutive actions', () => {
    const node: PluginUiNodeContract = {
      type: 'card',
      key: 'channelCard',
      title: { default: 'Twitch Live', i18key: '' },
      children: [
        { type: 'form', key: 'channelForm' },
        {
          type: 'button',
          label: { default: 'Connect', i18key: '' },
          variant: 'primary',
          action: { type: NODE_TYPE.pluginAction, actionType: 'tiktools.twitch.connect' },
        },
        {
          type: 'button',
          label: { default: 'Disconnect', i18key: '' },
          variant: 'danger',
          action: { type: NODE_TYPE.pluginAction, actionType: 'tiktools.twitch.disconnect' },
        },
        {
          type: 'button',
          label: { default: 'Refresh status', i18key: '' },
          action: { type: NODE_TYPE.pluginAction, actionType: 'tiktools.twitch.status' },
        },
      ],
    };
    const wrapper = mountWithPlugins(PluginUiNode, {
      props: { node, context: context(), nodeKey: 's0' },
    });

    expect(wrapper.attributes('data-plugin-node')).toBe('channelCard');
    const input = wrapper.get('input');
    expect(input.attributes('placeholder')).toBe('shroud');
    expect(wrapper.text()).toContain('Twitch channel');

    const groups = wrapper.findAll('.ui-plugin-node-actions');
    const actions = groups.find((group) => group.text().includes('Connect'));
    expect(actions).toBeDefined();
    expect(actions?.text()).toContain('Disconnect');
    expect(actions?.text()).toContain('Refresh status');
    expect(actions?.findAll('button')).toHaveLength(3);
  });

  test('resolves local checkbox bindings and keeps option-source bindings read-only', async () => {
    const ctx = context();
    const set = vi.fn<PluginUiContext['local']['set']>();
    ctx.local.set = set;
    const node: PluginUiNodeContract = {
      type: 'stack',
      children: [
        { type: 'checkbox', bind: 'local.enabled' },
        { type: 'checkbox', bind: 'source.channel' },
      ],
    };
    const wrapper = mountWithPlugins(PluginUiNode, { props: { node, context: ctx, nodeKey: 's0' } });
    const inputs = wrapper.findAll('input[type="checkbox"]');
    await defined(inputs[0]).setValue(true);
    expect(set).toHaveBeenCalledWith('enabled', true);
    expect(defined(inputs[1]).attributes('disabled')).toBeDefined();
  });

  test('blocks both save actions until a JSON draft is valid and clears errors on unmount', async () => {
    const ctx = context();
    const save = vi.fn<PluginUiContext['settings']['save']>(() => Promise.resolve(true));
    ctx.settings.save = save;
    const node: PluginUiNodeContract = {
      type: 'stack',
      children: [
        { type: 'form', schema: { type: 'object', properties: { config: { type: 'object' } } } },
        { type: 'button', action: { type: 'save-settings' } },
      ],
    };
    const wrapper = mountWithPlugins(PluginUiNode, { props: { node, context: ctx, nodeKey: 's0' } });
    const actions = wrapper.findAll('.ui-plugin-node-actions button');
    expect(actions).toHaveLength(2);
    const editor = wrapper.get('textarea');
    await editor.setValue('{');
    for (const action of actions) expect(action.attributes('disabled')).toBeDefined();
    expect(save).not.toHaveBeenCalled();
    await editor.setValue('{"active":true}');
    for (const action of actions) expect(action.attributes('disabled')).toBeUndefined();
    await defined(actions[1]).trigger('click');
    await flushPromises();
    expect(save).toHaveBeenCalledWith({ config: { active: true } });
    await editor.setValue('{');
    expect(ctx.formDrafts.invalid.size).toBe(1);
    wrapper.unmount();
    expect(ctx.formDrafts.invalid.size).toBe(0);
  });

  test('saves edits to sibling forms together while keeping unrelated server values', async () => {
    const ctx = context();
    const save = vi.fn<PluginUiContext['settings']['save']>(() => Promise.resolve(true));
    ctx.settings.save = save;
    defined(ctx.settings.state).values = { channel: 'first', topic: 'old', enabled: true };
    const node: PluginUiNodeContract = {
      type: 'stack',
      children: [
        { type: 'form' },
        { type: 'form', schema: { type: 'object', properties: { topic: { type: 'string' } } } },
        { type: 'button', key: 'saveAll', action: { type: 'save-settings' } },
      ],
    };
    const wrapper = mountWithPlugins(PluginUiNode, { props: { node, context: ctx, nodeKey: 's0' } });
    const inputs = wrapper.findAll('input');
    await defined(inputs[0]).setValue('second');
    await defined(inputs[1]).setValue('updated');
    await wrapper.get('[data-plugin-node="saveAll"] button').trigger('click');
    await flushPromises();
    expect(save).toHaveBeenCalledWith({ channel: 'second', topic: 'updated', enabled: true });
    expect(ctx.formDrafts.values.size).toBe(0);
  });

  test('renders structured action status from the plugin outcome', async () => {
    const node: PluginUiNodeContract = {
      type: NODE_TYPE.actionStatus,
      action: { type: NODE_TYPE.pluginAction, actionType: 'tiktools.twitch.status' },
      pollMs: 60_000,
    };
    const wrapper = mountWithPlugins(PluginUiNode, {
      props: { node, context: context(), nodeKey: 's0' },
    });
    await flushPromises();

    expect(wrapper.text()).toContain('Connected to #room');
    expect(wrapper.text()).toContain('room');
    expect(wrapper.text()).toContain('connected');
    expect(wrapper.text()).toContain('running');
  });


  test('disables incompatible actions from published local state', () => {
    const ctx = context();
    ctx.local.get = (name) => (name === 'connectionPhase' ? 'connected' : undefined);
    const node: PluginUiNodeContract = {
      type: 'button',
      label: { default: 'Connect', i18key: '' },
      action: { type: NODE_TYPE.pluginAction, actionType: 'tiktools.twitch.connect' },
      disabledWhen: { bind: 'local.connectionPhase', values: ['connected', 'connecting'] },
    };
    const wrapper = mountWithPlugins(PluginUiNode, {
      props: { node, context: ctx, nodeKey: 's0' },
    });
    expect(wrapper.get('button').attributes('disabled')).toBeDefined();
  });

  test('shows inline pending and persistent error feedback for actions', async () => {
    let settle!: (value: ReturnType<typeof outcome>) => void;
    const execute = vi.fn(
      (actionType: string) =>
        new Promise<ReturnType<typeof outcome>>((resolve) => {
          settle = resolve;
          void actionType;
        }),
    );
    const node: PluginUiNodeContract = {
      type: 'button',
      label: { default: 'Connect', i18key: '' },
      action: { type: NODE_TYPE.pluginAction, actionType: 'tiktools.twitch.connect' },
    };
    const wrapper = mountWithPlugins(PluginUiNode, {
      props: { node, context: context(execute), nodeKey: 's0' },
    });

    await wrapper.get('button').trigger('click');
    expect(wrapper.get('button').attributes('disabled')).toBeDefined();
    expect(wrapper.text()).toContain('Working…');

    settle({ ...outcome('tiktools.twitch.connect'), ok: false, error: 'channel is required' });
    await flushPromises();
    expect(wrapper.get('button').attributes('disabled')).toBeUndefined();
    expect(wrapper.text()).toContain('channel is required');
  });
});
