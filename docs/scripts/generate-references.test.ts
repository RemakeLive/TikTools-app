import { expect, test } from 'bun:test';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { generateReferences } from './generate-references.ts';

test('generates references from a clean directory and reconciles stale fragments', async () => {
  const outputDirectory = await mkdtemp(join(tmpdir(), 'tiktools-doc-references-'));
  try {
    await expect(generateReferences({ outputDirectory, check: true })).rejects.toThrow('Stale generated reference');
    await generateReferences({ outputDirectory });
    const controlReference = join(outputDirectory, 'control-api.en.md');
    const original = await readFile(controlReference, 'utf8');
    expect(original.length).toBeGreaterThan(0);
    expect(await Bun.file(join(outputDirectory, 'components/buttons.en.md')).exists()).toBe(true);
    await generateReferences({ outputDirectory, check: true });

    const obsolete = join(outputDirectory, 'cli-domain-obsolete.en.md');
    await writeFile(obsolete, 'Obsolete reference');
    await writeFile(controlReference, 'Stale reference');
    await expect(generateReferences({ outputDirectory, check: true })).rejects.toThrow('Stale generated reference');
    await generateReferences({ outputDirectory });
    expect(await Bun.file(obsolete).exists()).toBe(false);
    expect(await readFile(controlReference, 'utf8')).toBe(original);
    await generateReferences({ outputDirectory, check: true });
  } finally {
    await rm(outputDirectory, { recursive: true, force: true });
  }
});
