import { readdir, stat } from 'node:fs/promises';
import { join, resolve } from 'node:path';

/**
 * Optional external plugin checkout (`RemakeLive/remakelive-studio-plugins`).
 *
 * RemakeLive Studio never requires it: builds, tests and startup work without it.
 * Explicit staging and manual catalog commands can discover a sibling.
 * Normal startup requires an opt-in before staging examples. Resolution order:
 *
 * 1. `TIKTOOLS_PLUGINS_REPO` (an explicit path; empty or `off` disables).
 * 2. The adjacent Studio plugins repository, including existing checkouts.
 */
export const PLUGINS_REPO_ENV = 'TIKTOOLS_PLUGINS_REPO';
export const PLUGINS_REPO_NAME = 'remakelive-studio-plugins';

async function isDirectory(path: string): Promise<boolean> {
  try {
    return (await stat(path)).isDirectory();
  } catch {
    return false;
  }
}

export async function resolvePluginsRepository(
  repositoryRoot: string,
  environment: Record<string, string | undefined> = process.env,
): Promise<string | null> {
  const explicit = environment[PLUGINS_REPO_ENV];
  if (explicit !== undefined) {
    const value = explicit.trim();
    if (value === '' || value.toLowerCase() === 'off') return null;
    const path = resolve(repositoryRoot, value);
    if (await isDirectory(join(path, 'plugins'))) return path;
    console.warn(`${PLUGINS_REPO_ENV}=${value} has no plugins/ directory; skipping external plugins.`);
    return null;
  }
  for (const name of [PLUGINS_REPO_NAME, 'plugins-example-tiktools']) {
    const sibling = resolve(repositoryRoot, '..', name);
    if (await isDirectory(join(sibling, 'plugins'))) return sibling;
  }
  return null;
}

/** Package directories (`<repo>/plugins/<name>/plugin.json`), sorted. */
export async function externalPluginDirectories(pluginsRepository: string): Promise<string[]> {
  const root = join(pluginsRepository, 'plugins');
  const directories: string[] = [];
  for (const entry of await readdir(root, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const directory = join(root, entry.name);
    try {
      if ((await stat(join(directory, 'plugin.json'))).isFile()) directories.push(directory);
    } catch {
      // Not a package directory.
    }
  }
  return directories.sort();
}
