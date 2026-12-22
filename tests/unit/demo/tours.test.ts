import { describe, expect, it } from 'vitest';
import { parseDemoOptions } from '@demo/scenarios.ts';
import { tourRegistry } from '@/features/guided-help/model/registry.ts';
import { demoTutorialIds, scenarioTour, tourForRoute } from '@demo/tours.ts';

describe('demo tour recommendations', () => {
  it('excludes non-demo tours from the catalog', () => {
    for (const excluded of ['backup', 'backupRestore', 'overlay', 'overlayObs', 'rankings']) {
      expect(demoTutorialIds, excluded).not.toContain(excluded);
    }
  });

  it('keeps desktop overlay tutorials and the ranking OBS step out of public demo URLs', () => {
    expect(tourRegistry.overlay.route).toBe('/overlays');
    expect(tourRegistry.overlayObs.steps.map((step) => step.id)).toContain('url');
    expect(tourRegistry.rankings.steps.map((step) => step.id)).toContain('obs');
    expect(parseDemoOptions('?tour=connection').tour).toBe('connection');
    for (const tour of ['overlay', 'overlayObs', 'rankings']) {
      expect(() => parseDemoOptions(`?tour=${tour}`)).toThrow('Invalid demo parameters.');
    }
  });

  it('recommends the tour for the section currently open', () => {
    expect(tourForRoute('/connections', 'feed')).toBe('connection');
    expect(tourForRoute('/feed', 'connection')).toBe('feed');
    expect(tourForRoute('/plugins/plugin-id/page', 'connection')).toBe('plugin');
    expect(tourForRoute('/overlays', 'connection')).toBe('connection');
    expect(tourForRoute('/points', 'connection')).toBe('points');
    expect(tourForRoute('/debug', 'connection')).toBe('diagnostics');
    expect(tourForRoute('/automations', 'connection')).toBe('automationEvents');
    expect(tourForRoute('/automations?view=variables', 'connection')).toBe('automationVariables');
  });

  it('falls back to the scenario tour on catalog and settings pages', () => {
    expect(tourForRoute('/components/buttons', 'points')).toBe('points');
    expect(tourForRoute('/settings', 'plugins')).toBe('settings');
    expect(scenarioTour('analytics')).toBe('analytics');
  });
});
