/** Check the embedded browser bundle against the pinned SDK dependency. */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const root = process.cwd();
const host = join(root, 'node_modules/@tiktools/plugin-ui-host/plugin-ui');
const uiRoot = dirname(Bun.resolveSync('@tiktools/plugin-ui/package.json', root));
const tourBundle = Bun.resolveSync('@remakelive/tour-engine', uiRoot);
const hostedTour = join(host, 'tour.js');
// The host serves exactly one module at the public tour URL. Byte parity
// alone would also accept a facade referencing unserved sibling modules.
const tourBytes = readFileSync(tourBundle);
const tourModule = new Bun.Transpiler({ loader: 'js' }).scan(tourBytes.toString());
if (tourModule.imports.length || !tourModule.exports.includes('startTour')) {
  throw new Error('The hosted tour must export startTour and bundle all runtime imports.');
}
if (!tourBytes.equals(readFileSync(hostedTour))) {
  throw new Error('Host and plugin UI use different tour engines. Update both SDK release pins together.');
}
