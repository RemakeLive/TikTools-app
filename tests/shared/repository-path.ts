import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');

/** Resolve repository fixtures and scripts independently of the test's cwd. */
export function repositoryPath(path: string): string {
  return resolve(repositoryRoot, path);
}
