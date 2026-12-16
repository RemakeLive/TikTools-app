import { afterEach, expect, test, vi } from 'vitest';

// Fake-timer tests restore real timers even when an assertion fails.
afterEach(() => {
  vi.useRealTimers();
});
import { createFakeControlClient } from '@/shared/lib/testing/fake-control-client.ts';
import { usePlugins } from '@/entities/plugin/model/plugins-state.ts';
import { useAutomation } from '../../../../../../src/web/entities/automation/model/automation-state.ts';
import { RPC, TOPIC } from '../../../../../shared/index.ts';

function harness() {
  let finish!: (value: unknown) => void;
  const stalled = new Promise<unknown>((resolve) => { finish = resolve; });
  const control = createFakeControlClient(() => stalled);
  const calls = () => control.calls.map((call) => call.method);
  return { client: control.client, calls, emit: control.emitTopic, finish: (value: unknown) => finish(value), listeners: control.listenerCount };
}

test('100 feature remounts return subscriptions to baseline and cancel debounced refresh', async () => {
  vi.useFakeTimers();
  const state = harness();
  for (let cycle = 0; cycle < 100; ++cycle) {
    const automation = useAutomation(state.client);
    const plugins = usePlugins(state.client, { translate: (key) => key, refreshBehavior: async () => {}, reportError() {} });
    state.emit(TOPIC.workflowChanged, {});
    state.emit('plugin.progress', { pluginId: 'p', state: 'ready', message: '' });
    automation.dispose();
    plugins.dispose();
    automation.dispose();
    plugins.dispose();
    expect(state.listeners()).toBe(0);
  }
  await vi.advanceTimersByTimeAsync(250);
  vi.useRealTimers();
  expect(state.calls()).toHaveLength(0);
});

test('disposed plugins ignore outstanding settings completion', async () => {
  const state = harness();
  const plugins = usePlugins(state.client, { translate: (key) => key, refreshBehavior: async () => {}, reportError() {} });
  plugins.handleGetPluginSettings('p');
  plugins.dispose();
  state.finish({ pluginId: 'p', schema: {}, values: { old: true } });
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(plugins.pluginSettings.value).toEqual({});
  expect(state.calls()).toEqual([RPC.pluginsSettingsGet]);
});
