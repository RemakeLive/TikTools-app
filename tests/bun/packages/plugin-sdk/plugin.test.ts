import { expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

test('synthetic host manifests only use keys the schema knows', () => {
  const schemaPath = Bun.resolveSync('@tiktools/plugin-sdk/plugin.schema.json', import.meta.dir);
  const schema: { properties: Record<string, unknown> } = JSON.parse(readFileSync(schemaPath, 'utf8'));
  const fixtures = join(import.meta.dir, '..', '..', '..', '..', 'tests', 'fixtures', 'host');
  const manifests = readdirSync(fixtures).filter((name) => name.endsWith('.json'));
  expect(manifests.length).toBeGreaterThan(0);
  for (const manifest of manifests) {
    const parsed: Record<string, unknown> = JSON.parse(readFileSync(join(fixtures, manifest), 'utf8'));
    for (const key of Object.keys(parsed)) {
      if (key === '$schema' || key === 'apiVersion') continue;
      expect(Object.keys(schema.properties)).toContain(key);
    }
  }
});
