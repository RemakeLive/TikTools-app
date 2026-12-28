import { normalizeVersion } from './bump-version.ts';
import { taggedAssetPrefix, writeReleaseChecksums } from '../lib/release-assets.ts';

const [directory, mode, ...extra] = process.argv.slice(2);
const tag = process.env.RELEASE_TAG;
if (!directory || (mode !== '--backend' && mode !== '--installers-only') || extra.length || !tag?.startsWith('v')) {
  throw new Error('Expected RELEASE_TAG and <asset-directory> --backend|--installers-only');
}
const prefix = await taggedAssetPrefix(process.env.TIKTOOLS_RELEASE_MANIFESTS);
await writeReleaseChecksums(directory, normalizeVersion(tag), mode === '--backend', prefix);
