import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { resolve, relative } from 'node:path';
import { sha256File, walkFiles } from '../lib/fs-artifacts.ts';
import { sourceCommit as gitSourceCommit, workingTreeDirty } from '../lib/git-tools.ts';
import { siteConfig } from '../lib/site-config.ts';
import { ownerManifestPath } from '../release/publish-site.ts';

const root = resolve(import.meta.dirname, '../..');
const output = resolve(root, 'dist/app-site');
const sourceCommit = gitSourceCommit(root);
const dirty = workingTreeDirty(root);
if (dirty && process.env.TIKTOOLS_SITE_ALLOW_DIRTY !== '1') throw new Error('Commit the app source before assembling an artifact, or set TIKTOOLS_SITE_ALLOW_DIRTY=1 for a local preview.');
await readFile(resolve(root, 'dist/demo/index.html'));
await readFile(resolve(root, 'dist/web-app/index.html'));
await readFile(resolve(root, 'dist/api/v1/site-api.json'));
const info = JSON.parse(await readFile(resolve(root, 'dist/demo/.build-info.json'), 'utf8')) as { sourceCommit: string; base: string; dirty: boolean; kind: string };
if (info.sourceCommit !== sourceCommit || info.base !== siteConfig().base || info.kind !== 'demo' || (!dirty && info.dirty)) throw new Error('Rebuild demo: its source revision or deployment base differs from this assembly.');
const webInfo = JSON.parse(await readFile(resolve(root, 'dist/web-app/.build-info.json'), 'utf8')) as { sourceCommit: string; base: string; dirty: boolean; kind: string };
if (webInfo.sourceCommit !== sourceCommit || webInfo.base !== siteConfig().base || webInfo.kind !== 'web-app' || (!dirty && webInfo.dirty)) throw new Error('Rebuild web app: its source revision or deployment base differs from this assembly.');
await rm(output, { recursive: true, force: true });
await mkdir(output, { recursive: true });
await cp(resolve(root, 'dist/web-app'), resolve(output, 'app'), { recursive: true });
await cp(resolve(root, 'dist/demo'), resolve(output, 'demo'), { recursive: true });
await cp(resolve(root, 'dist/api'), resolve(output, 'api'), { recursive: true });
const manifest: Record<string, string> = {};
for (const path of (await walkFiles(output)).sort()) {
  manifest[relative(output, path).replaceAll('\\', '/')] = await sha256File(path);
}
const manifestName = ownerManifestPath('app');
await writeFile(resolve(output, manifestName), `${JSON.stringify({ version: 1, owner: 'app', sourceCommit, dirty, base: siteConfig().base, files: manifest }, null, 2)}\n`);
console.log(`Assembled ${Object.keys(manifest).length} app-owned files from ${sourceCommit}${dirty ? ' (local dirty preview)' : ''} into dist/app-site.`);
