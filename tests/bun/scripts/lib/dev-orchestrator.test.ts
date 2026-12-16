import { expect, test } from 'bun:test';
import { shouldStageDevelopmentPlugins } from '../../../../scripts/lib/dev-orchestrator.ts';

test('startup requires an explicit catalog or package selection', () => {
  expect(shouldStageDevelopmentPlugins({})).toBe(false);
  expect(shouldStageDevelopmentPlugins({ TIKTOOLS_PLUGINS_REPO: '../catalog' })).toBe(true);
  expect(shouldStageDevelopmentPlugins({ TIKTOOLS_DEV_PLUGINS_ONLY: 'fixture.example' })).toBe(true);
});

test('disabling the catalog takes precedence over package selection', () => {
  for (const value of [' off ', 'OFF', '']) {
    expect(shouldStageDevelopmentPlugins({
      TIKTOOLS_PLUGINS_REPO: value,
      TIKTOOLS_DEV_PLUGINS_ONLY: 'fixture.example',
    })).toBe(false);
  }
  expect(shouldStageDevelopmentPlugins({
    TIKTOOLS_SKIP_DEV_PLUGINS: '1',
    TIKTOOLS_PLUGINS_REPO: '../catalog',
  })).toBe(false);
});
