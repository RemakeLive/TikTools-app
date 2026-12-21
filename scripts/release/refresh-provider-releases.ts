import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fetchRelease, type ReleasePin } from '../lib/provider-release.ts';

const file = resolve(import.meta.dir, '../../providers.lock');
const lock: { providers: ReleasePin[] } = JSON.parse(await readFile(file, 'utf8'));
const selected = process.argv.slice(2);
if (selected.some(id => !lock.providers.some(pin => pin.id === id))) throw new Error('unknown provider');
for (const pin of lock.providers) {
  if (selected.length && !selected.includes(pin.id)) continue;
  for (const target of ['linux-x86_64', 'windows-x86_64']) {
    const release = await fetchRelease(pin, target);
    pin.artifacts[target] = release.digest;
    console.log(pin.id, target, release.digest);
  }
}
await writeFile(file, JSON.stringify(lock, null, 2) + '\n');
