import { sourceCommit, workingTreeDirty } from './git-tools.ts';
import { resolve } from 'node:path';
import { siteConfig } from './site-config.ts';

export function buildProvenance(kind: 'demo' | 'web-app') {
  const root = resolve(import.meta.dirname, '../..');
  return { version: 1, kind, sourceCommit: sourceCommit(root), dirty: workingTreeDirty(root), base: siteConfig().base };
}
