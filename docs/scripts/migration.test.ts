import { afterEach, expect, test } from 'bun:test';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { disposeMdItInstance } from '@remakelive/vizepress';
import { migrationErrors } from './migration.ts';

const roots: string[] = [];
afterEach(async () => {
  // VizePress caches the first content root, including temporary fixtures.
  disposeMdItInstance();
  await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});
async function fixture() {
  const root = await mkdtemp(join(tmpdir(), 'tiktools-docs-migration-')); roots.push(root);
  const original = '# Original guide\n'; const image = 'original image';
  const hash = (value: string) => createHash('sha256').update(value).digest('hex');
  const sourceCommit = 'a'.repeat(40);
  await mkdir(join(root, 'docs/internal/archive/docs'), { recursive: true });
  await mkdir(join(root, 'docs/content/en/user'), { recursive: true });
  await writeFile(join(root, 'docs/internal/archive/docs/OLD.md'), original);
  await writeFile(join(root, 'docs/internal/archive/docs/old.png'), image);
  await writeFile(join(root, 'docs/content/en/user/index.md'), '# Current guide\n');
  const entry = { source: 'docs/OLD.md', destinations: ['docs/content/en/user/index.md'], archive: 'docs/internal/archive/docs/OLD.md', archiveRetention: undefined as { kind: 'git-only'; reason: string } | undefined, sourceSha256: hash(original), audience: 'user', status: 'available', migrationStatus: 'migrated', linkTreatment: { kind: 'archived-source-removed', legacyPathPreserved: false, anchorDestinations: { 'original-guide': ['docs/content/en/user/index.md'] } } };
  await writeFile(join(root, 'docs/inventory.json'), JSON.stringify({ sourceCommit, documents: [{ source: entry.source, sha256: hash(original), anchors: ['original-guide'], links: [{ target: '#original-guide', kind: 'link' }] }], assets: [{ source: 'docs/old.png', sha256: hash(image) }] }));
  const asset: {
    source: string;
    sourceSha256: string;
    archive: string;
    archiveRetention?: { kind: 'git-only'; reason: string };
    linkTreatment: { kind: string; legacySourceRemoved: boolean };
  } = {
    source: 'docs/old.png',
    sourceSha256: hash(image),
    archive: 'docs/internal/archive/docs/old.png',
    linkTreatment: { kind: 'archived-copy-only', legacySourceRemoved: true },
  };
  const historicalLinkDecisions = {
    commit: 'b'.repeat(40),
    path: 'docs/migration-map.json',
    url: `https://github.com/RemakeLive/TikTools-app/blob/${'b'.repeat(40)}/docs/migration-map.json`,
    count: 1,
  };
  const migration = { sourceCommit, entries: [entry], assets: [asset], historicalLinkDecisions };
  const save = () => writeFile(join(root, 'docs/migration-map.json'), JSON.stringify(migration));
  await save(); return { root, migration, save };
}

test('removed legacy documents and images remain covered by exact archives and current destinations', async () => {
  const { root } = await fixture(); expect(await migrationErrors(root)).toEqual([]);
});
test('migration destinations validate generated heading fragments', async () => {
  const { root, migration, save } = await fixture();
  const entry = migration.entries[0]!;
  entry.destinations = ['docs/content/en/user/index.md#current-guide'];
  await save();
  expect(await migrationErrors(root)).toEqual([]);
  entry.destinations = ['docs/content/en/user/index.md#missing'];
  await save();
  expect((await migrationErrors(root)).join('\n')).toContain('Missing migration anchor');
});
test('topic migration targets cannot bypass fragment validation or omit an original topic', async () => {
  const { root, migration, save } = await fixture();
  migration.entries[0]!.linkTreatment.anchorDestinations['original-guide'] = ['docs/content/en/user/index.md#missing'];
  await save();
  expect((await migrationErrors(root)).join('\n')).toContain('Missing migration anchor');
  migration.entries[0]!.linkTreatment.anchorDestinations['original-guide'] = [];
  await save();
  expect((await migrationErrors(root)).join('\n')).toContain('Missing topic migration');
});
test('cleanup policy rejects reintroduced legacy copies', async () => {
  const { root } = await fixture();
  await writeFile(join(root, 'docs/OLD.md'), 'duplicate'); await writeFile(join(root, 'docs/old.png'), 'duplicate');
  const errors = (await migrationErrors(root)).join('\n');
  expect(errors).toContain('Retired legacy document was restored'); expect(errors).toContain('Retired legacy asset was restored');
});
test('removing compatibility files cannot hide a missing or changed archive', async () => {
  const { root } = await fixture(); await writeFile(join(root, 'docs/internal/archive/docs/OLD.md'), 'changed');
  await rm(join(root, 'docs/internal/archive/docs/old.png'));
  const errors = (await migrationErrors(root)).join('\n');
  expect(errors).toContain('Changed historical bytes'); expect(errors).toContain('Missing historical asset');
});
test('explicit Git-only retirement keeps coverage without a local historical copy', async () => {
  const { root, migration, save } = await fixture();
  const entry = migration.entries[0]!;
  entry.archive = `https://github.com/nglmercer/TikTools-app/blob/${migration.sourceCommit}/${entry.source}`;
  entry.archiveRetention = { kind: 'git-only', reason: 'Obsolete implementation plan; guidance migrated to the current guide.' };
  await rm(join(root, 'docs/internal/archive/docs/OLD.md'));
  await save();
  expect(await migrationErrors(root)).toEqual([]);
  await writeFile(join(root, 'docs/internal/archive/docs/OLD.md'), 'restored');
  expect((await migrationErrors(root)).join('\n')).toContain('Retired archive was restored');
});
test('Git-only retirement requires a reason, immutable provenance and original topic coverage', async () => {
  const { root, migration, save } = await fixture();
  const entry = migration.entries[0]!;
  entry.archiveRetention = { kind: 'git-only', reason: 'Obsolete report' };
  entry.archive = `https://github.com/nglmercer/TikTools-app/blob/main/${entry.source}`;
  await rm(join(root, 'docs/internal/archive/docs/OLD.md'));
  await save();
  expect((await migrationErrors(root)).join('\n')).toContain('Invalid Git-only retirement');
  entry.archive = `https://github.com/nglmercer/TikTools-app/blob/${migration.sourceCommit}/${entry.source}`;
  entry.archiveRetention.reason = '';
  await save();
  expect((await migrationErrors(root)).join('\n')).toContain('Invalid Git-only retirement');
  entry.archiveRetention.reason = 'Obsolete report';
  entry.linkTreatment.anchorDestinations['original-guide'] = [];
  await save();
  expect((await migrationErrors(root)).join('\n')).toContain('Missing topic migration');
});
test('the removal policy cannot silently retire maintained repository entry points', async () => {
  const { root, migration, save } = await fixture();
  const entry = migration.entries[0]!; entry.source = 'README.md';
  const inventory = JSON.parse(await Bun.file(join(root, 'docs/inventory.json')).text()); inventory.documents[0].source = entry.source;
  await writeFile(join(root, 'docs/inventory.json'), JSON.stringify(inventory)); await save();
  expect((await migrationErrors(root)).join('\n')).toContain('Invalid removed-source policy');
});

test('Git-only image retirement preserves coverage without a local image copy', async () => {
  const { root, migration, save } = await fixture();
  const [asset] = migration.assets;
  if (!asset) throw new Error('Missing asset fixture');
  asset.archive = `https://github.com/nglmercer/TikTools-app/blob/${migration.sourceCommit}/${asset.source}`;
  asset.archiveRetention = { kind: 'git-only', reason: 'Historical image retained in source commit.' };
  asset.linkTreatment.kind = 'archived-git-only';
  await rm(join(root, 'docs/internal/archive/docs/old.png'));
  await save();
  expect(await migrationErrors(root)).toEqual([]);

  await writeFile(join(root, 'docs/internal/archive/docs/old.png'), 'restored');
  await writeFile(join(root, asset.source), 'restored');
  const errors = (await migrationErrors(root)).join('\n');
  expect(errors).toContain('Retired asset archive was restored');
  expect(errors).toContain('Retired legacy asset was restored');
});

test('Git-only images require the immutable source URL and explicit retirement policy', async () => {
  const { root, migration, save } = await fixture();
  const [asset] = migration.assets;
  if (!asset) throw new Error('Missing asset fixture');
  asset.archiveRetention = { kind: 'git-only', reason: 'Historical image' };
  asset.archive = `https://github.com/nglmercer/TikTools-app/blob/main/${asset.source}`;
  asset.linkTreatment.kind = 'archived-git-only';
  await rm(join(root, 'docs/internal/archive/docs/old.png'));
  await save();
  expect((await migrationErrors(root)).join('\n')).toContain('Invalid Git-only asset retirement');

  asset.archive = `https://github.com/nglmercer/TikTools-app/blob/${migration.sourceCommit}/${asset.source}`;
  asset.archiveRetention.reason = '';
  await save();
  expect((await migrationErrors(root)).join('\n')).toContain('Invalid Git-only asset retirement');
});

test('historical link decisions must reference the immutable audit and cover the inventory', async () => {
  const { root, migration, save } = await fixture();
  migration.historicalLinkDecisions.count = 0;
  await save();
  expect((await migrationErrors(root)).join('\n')).toContain('Missing or invalid immutable historical link decisions');

  migration.historicalLinkDecisions.count = 1;
  migration.historicalLinkDecisions.url = 'https://github.com/RemakeLive/TikTools-app/blob/remake/docs/migration-map.json';
  await save();
  expect((await migrationErrors(root)).join('\n')).toContain('Missing or invalid immutable historical link decisions');
});
