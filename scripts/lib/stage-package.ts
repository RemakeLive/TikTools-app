import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Plugin } from 'vite';
import { stageAsset, stageDigest, stageScriptHash, stageSize } from '../../src/web/demo/alerts/release.ts';

// A separate lazy module keeps the compressed release off the startup path.
// The browser never needs access to GitHub or an external plugin registry.
export function stagePackage(root: string): Plugin {
  const bridge = readFileSync(resolve(root, 'alerts/frame.js'), 'utf8').replaceAll('\r\n', '\n');
  const hash = 'sha256-' + createHash('sha256').update(bridge).digest('base64');
  return {
    name: 'stage-package',
    async config(_, { isPreview }) {
      if (isPreview) return;
      const response = await fetch(stageAsset, { signal: AbortSignal.timeout(30000) });
      if (!response.ok) throw new Error('Stage Alerts download failed: ' + response.status);
      const bytes = Buffer.from(await response.arrayBuffer());
      if (bytes.length !== stageSize || createHash('sha256').update(bytes).digest('hex') !== stageDigest) {
        throw new Error('Stage Alerts package mismatch');
      }
      return { define: {
        __STAGE_ARCHIVE__: JSON.stringify(bytes.toString('base64')),
        __STAGE_BRIDGE__: JSON.stringify(bridge),
      } };
    },
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        return html.replace("script-src 'self';", `script-src 'self' '${hash}' '${stageScriptHash}';`);
      },
    },
  };
}
