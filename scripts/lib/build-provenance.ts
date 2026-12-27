import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { siteConfig } from './site-config.ts';

export function buildProvenance(kind: 'demo' | 'web-app') {
  const root = resolve(import.meta.dirname, '../..');
  const git = (...args: string[]) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
  const dirty = git('status', '--porcelain', '--', '.') !== '';
  return { version: 1, kind, sourceCommit: git('rev-parse', 'HEAD'), dirty, base: siteConfig().base };
}
