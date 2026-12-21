import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import {
  developmentPluginBuildProfile,
  developmentPluginSources,
  RELEASE_DEVELOPMENT_PLUGINS_ENV,
} from '../../../scripts/lib/dev-plugin-sources.ts';

it('stages textintel and moderation as release by default, ordinary plugins as debug', () => {
  expect(developmentPluginBuildProfile('textintel', {})).toBe('release');
  expect(developmentPluginBuildProfile('moderation', {})).toBe('release');
  expect(developmentPluginBuildProfile('tiktools.event-gateway', {})).toBe('debug');
  expect(developmentPluginBuildProfile('tts', {})).toBe('debug');
});

it('lets the env override replace the release set exactly', () => {
  const only = { [RELEASE_DEVELOPMENT_PLUGINS_ENV]: 'tts, textintel' };
  expect(developmentPluginBuildProfile('tts', only)).toBe('release');
  expect(developmentPluginBuildProfile('textintel', only)).toBe('release');
  expect(developmentPluginBuildProfile('moderation', only)).toBe('debug');

  // An explicitly empty override disables release staging entirely.
  const empty = { [RELEASE_DEVELOPMENT_PLUGINS_ENV]: '' };
  expect(developmentPluginBuildProfile('textintel', empty)).toBe('debug');
  expect(developmentPluginBuildProfile('moderation', empty)).toBe('debug');
});


it('does not stage a legacy Twitch reference from an external catalog', async () => {
  const repo = await mkdtemp(join(tmpdir(), 'tiktools-dev-plugin-sources-'));
  try {
    const addPlugin = async (name: string, id: string) => {
      const directory = join(repo, 'plugins', name);
      await mkdir(directory, { recursive: true });
      await writeFile(join(directory, 'plugin.json'), JSON.stringify({ id }));
      return directory;
    };
    await addPlugin('twitch', 'tiktools.twitch');
    const remote = await addPlugin('remote', 'tiktools.remote-control');
    await expect(developmentPluginSources(repo)).resolves.toEqual([
      { packageDirectory: remote, cargoTargetDirectory: join(repo, 'target') },
    ]);
    await expect(developmentPluginSources(null)).resolves.toEqual([]);
  } finally {
    await rm(repo, { recursive: true, force: true });
  }
});
