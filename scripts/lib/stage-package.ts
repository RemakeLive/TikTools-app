import { createHash } from 'node:crypto';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import type { Plugin } from 'vite';
import { stageAsset, stageDigest, stageSize } from '../../src/web/demo/alerts/release.ts';

export function studioAssets(root: string) {
  const assets = mkdtempSync(resolve(tmpdir(), 'tiktools-studio-'));
  process.once('exit', () => rmSync(assets, { recursive: true, force: true }));
  cpSync(resolve(root, '../../../node_modules/@remakelive/stage-studio'), resolve(assets, 'studio'),
    { recursive: true, dereference: true });
  const page = resolve(assets, 'studio/index.html');
  writeFileSync(page, readFileSync(page, 'utf8').replace('<head>', '<head><meta name="robots" content="noindex">'));
  return assets;
}

// A separate lazy module keeps the compressed release off the startup path.
// The browser never needs access to GitHub or an external plugin registry.
export function stagePackage(root: string): Plugin {
  return {
    name: 'stage-package',
    async config(_, { isPreview }) {
      if (isPreview) return;
      const assets = studioAssets(root);
      const response = await fetch(stageAsset, { signal: AbortSignal.timeout(30000) });
      if (!response.ok) throw new Error('Stage Alerts download failed: ' + response.status);
      const bytes = Buffer.from(await response.arrayBuffer());
      if (bytes.length !== stageSize || createHash('sha256').update(bytes).digest('hex') !== stageDigest) {
        throw new Error('Stage Alerts package mismatch');
      }
      return { publicDir: assets, define: {
        __STAGE_ARCHIVE__: JSON.stringify(bytes.toString('base64')),
      } };
    },
  };
}
