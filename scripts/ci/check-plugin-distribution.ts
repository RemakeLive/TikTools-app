import { resolve } from 'node:path';
import { downloadWebSdk } from '../lib/web-sdk-release.ts';

for (const asset of await downloadWebSdk(resolve(import.meta.dir, '../..'))) {
  console.log(asset.sha256, asset.file);
}
