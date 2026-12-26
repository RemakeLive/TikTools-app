// Owner-selected recovery of an existing ranking/reveal widget's canonical URL.
import { isAbsolute, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { readOverlayStage } from './overlay-record.mjs';

try {
  const [plugins, owner, recordId, localId, confirm] = process.argv.slice(2);
  if (confirm !== '--confirm' || !plugins || !isAbsolute(plugins) || !owner) {
    throw new Error('Select a trusted plugins checkout, widget owner directory, Cloud ID and local ID, and confirm replacement');
  }
  const { scene } = await readOverlayStage(recordId, localId);
  const { directory, encode, file, publish } = await import(pathToFileURL(join(plugins, 'scripts/widget-revisions.ts')).href);
  const { readManifest } = await import(pathToFileURL(join(plugins, 'src/widgets/runtime/manifest.ts')).href);
  const root = resolve(owner);
  await directory(root);
  const documents = join(root, 'documents');
  await directory(documents);
  const existing = await file(join(documents, localId + '.json'));
  const manifest = readManifest(JSON.parse(existing.toString('utf8')), localId);
  if (!manifest || !['ranking', 'reveal'].includes(manifest.behavior.type)) {
    throw new Error('Recover a ranking or reveal manifest with the original local ID first');
  }

  // Map Cloud strings to Vue text nodes. The owner-local manifest defines
  // the snapshot binding, and the reviewed component code stays local.
  const titles = JSON.stringify(scene.layers.map(layer => layer.text ?? ''));
  const module = `
import { h } from 'vue';
const titles = ${titles};
export default {
  props: ['rows', 'winner'],
  render() {
    return h('section', { class: 'cloud-headline-widget' }, [
      ...titles.map(title => h('h2', title)),
      this.rows && h('ol', this.rows.map(row => h('li', { key: row.rank }, row.label + ' · ' + row.score))),
      this.winner && h('strong', { class: 'overlay-winner' }, this.winner),
    ]);
  },
};`;
  const css = '.cloud-headline-widget { color: white; font-family: system-ui, sans-serif; }';
  const snapshot = encode(Buffer.from(JSON.stringify(manifest)), Buffer.from(module), Buffer.from(css));
  await publish(documents, localId, snapshot);
  console.log('/widgets/cloud-overlay/#doc=' + localId);
} catch (error) {
  console.error(error instanceof SyntaxError ? 'Expected a valid Cloud record and local widget manifest' : error.message);
  process.exitCode = 1;
}
