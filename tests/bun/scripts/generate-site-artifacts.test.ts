import { describe, expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { generateSiteArtifacts } from '../../../scripts/build/generate-site-artifacts.ts';
import { defined } from '../../shared/index.ts';

const sha256 = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');

describe('generate-site-artifacts', () => {
  test('publishes demo, tours, showcase, components and contracts as versioned data', async () => {
    // Arrange
    const output = await mkdtemp(join(tmpdir(), 'tiktools-site-api-'));
    try {
      // Act
      const written = await generateSiteArtifacts(join(output, 'api'));

      // Assert
      const relatives = written.map((path) => path.slice(output.length + 1));
      expect(relatives).toContain('api/v1/site-api.json');
      expect(relatives).toContain('api/v1/contracts/control-api.json');
      expect(relatives).toContain('api/v1/contracts/automation-events.schema.json');
      expect(relatives).toContain('api/v1/provenance.json');

      const siteApi = JSON.parse(await readFile(join(output, 'api/v1/site-api.json'), 'utf8')) as {
        version: number;
        demo: {
          scenarios: Record<string, { route: string }>;
          embeddedPanels: Record<string, string>;
        };
        tours: {
          tutorialIds: string[];
          scenes: Record<string, Record<string, Record<string, { value: string, active?: boolean }[]>>>;
          scenarios: Record<string, string>;
          routes: Record<string, string>;
        };
        showcaseSteps: Array<{ id: string }>;
        components: { families: Record<string, { components: Array<{ props: string[][] }> }> };
      };
      expect(siteApi.version).toBe(1);
      expect(siteApi.demo.scenarios.feed?.route).toBe('/feed');
      expect(siteApi.demo.embeddedPanels.feed).toBe('/feed');
      expect(siteApi.tours.tutorialIds.length).toBeGreaterThan(10);
      expect(siteApi.tours.scenes.es?.webEvents?.filter?.find(row => row.active)?.value).toBe('!hello');
      const scenes = defined(siteApi.tours.scenes.en, 'English scenes');
      expect(scenes.feed?.filters?.find(row => row.active)?.value).toBe('Gifts');
      expect(scenes.settings?.review?.find(row => row.active)?.value).toContain('Manual');
      expect(scenes.automationEventChat?.conditions?.find(row => row.active)?.value).toBe('!dice');
      for (const id of siteApi.tours.tutorialIds) {
        expect(siteApi.tours.scenarios[id]).toBeDefined();
        expect(siteApi.tours.routes[id]?.startsWith('/')).toBe(true);
      }
      expect(siteApi.showcaseSteps.map((step) => step.id)).toEqual(['feed', 'inspector', 'automation', 'points', 'alerts']);
      expect(Object.keys(siteApi.components.families).length).toBeGreaterThan(10);
      const buttons = defined(siteApi.components.families.buttons, 'buttons family');
      expect(buttons.components[0]?.props.length).toBeGreaterThan(0);

      const provenance = JSON.parse(await readFile(join(output, 'api/v1/provenance.json'), 'utf8')) as { files: Record<string, string> };
      expect(provenance.files['v1/site-api.json']).toBe(sha256(await readFile(join(output, 'api/v1/site-api.json'))));
    } finally {
      await rm(output, { recursive: true, force: true });
    }
  });
});
