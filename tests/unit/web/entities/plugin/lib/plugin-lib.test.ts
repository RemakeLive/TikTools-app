import { describe, expect, it } from 'vitest';
import type { PluginStatus } from '../../../../../../src/automation/behavior/types.ts';
import { isMenuAction } from '@/shared/ui/menu/menu-types.ts';
import { pluginMenu } from '../../../../../../src/web/entities/plugin/lib/plugin-menu.ts';
import { findTestConnectionAction } from '../../../../../../src/web/entities/plugin/lib/plugin-test-action.ts';
import { actionType } from '../../../../support/automation.ts';

// Merged by entity (see analytics-lib.test.ts).


const actionTypes = [
  actionType({ id: 'l4d2.test_connection', source: { kind: 'plugin', pluginId: 'l4d2.interactive' } }),
  actionType({ id: 'l4d2.spawn_common', source: { kind: 'plugin', pluginId: 'l4d2.interactive' } }),
  actionType({ id: 'other.test_connection', source: { kind: 'plugin', pluginId: 'other.plugin' } }),
  actionType({ id: 'builtin.test_connection', source: { kind: 'builtin' } }),
];

describe('findTestConnectionAction', () => {
  it('finds the plugin self-check action', () => {
    expect(findTestConnectionAction(actionTypes, 'l4d2.interactive')).toBe('l4d2.test_connection');
  });

  it('ignores other plugins and builtin actions with the same suffix', () => {
    expect(findTestConnectionAction(actionTypes, 'other.plugin')).toBe('other.test_connection');
    expect(findTestConnectionAction(actionTypes, 'missing.plugin')).toBeNull();
    expect(findTestConnectionAction([], 'l4d2.interactive')).toBeNull();
  });
});

const t = (key: string) => key;

function plugin(overrides: Partial<PluginStatus> = {}, descriptor: Partial<PluginStatus['descriptor']> = {}): PluginStatus {
  return {
    installed: true, enabled: true, available: true, ...overrides,
    descriptor: {
      id: 'deck', source: 'user', name: { default: 'Deck', i18key: '' }, version: '1.0.0',
      description: { default: '', i18key: '' }, dependency: { default: '', i18key: '' },
      permissions: [], actionTypeIds: [], eventTypeIds: [], ...descriptor,
    },
  };
}

const actions = (entries: ReturnType<typeof pluginMenu>) =>
  entries.filter(isMenuAction).map((entry) => `${entry.id}${entry.disabled ? ':off' : ''}${entry.checked === undefined ? '' : `:${entry.checked}`}`);

describe('pluginMenu', () => {
  it('offers uninstall for user packages and remove for other sources', () => {
    expect(actions(pluginMenu(plugin(), [], t))).toEqual([
      'open', 'toggle-enabled:true', 'settings:off', 'connection:off', 'versions', 'test:off', 'uninstall',
    ]);
    expect(actions(pluginMenu(plugin({ available: false, enabled: false }, { source: 'development' }), [], t))).toEqual([
      'open', 'toggle-enabled:false', 'settings:off', 'connection:off', 'test:off', 'remove',
    ]);
  });

  it('enables tabs and the connection test from the plugin capabilities', () => {
    const types = [actionType({ id: 'deck.test_connection', source: { kind: 'plugin', pluginId: 'deck' } })];
    const menu = pluginMenu(plugin({}, { hasSettings: true, hasConnectionProbe: true }), types, t);
    expect(actions(menu)).toEqual(['open', 'toggle-enabled:true', 'settings', 'connection', 'versions', 'test', 'uninstall']);
  });

  it('offers install for plugins that are not installed, disabled when unavailable', () => {
    expect(actions(pluginMenu(plugin({ installed: false, enabled: false }, { source: 'builtin' }), [], t))).toEqual(['open', 'install']);
    expect(actions(pluginMenu(plugin({ installed: false, enabled: false, available: false }), [], t))).toEqual(['open', 'install:off']);
  });
});
