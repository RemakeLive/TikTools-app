/**
 * Optional Linux integration build. Never changes the checkout or installs a plugin.
 * From the host checkout with Bun 1.5.0, Git, tar and the normal Rust build tools:
 * bun scripts/tools/stage-widget-sdk.ts <sdk-checkout> <catalog-checkout> <bun-1.4.4>
 * Both repositories must already contain the commits below. The output is an
 * unsigned debug archive plus disposable sources, not a release or a grant.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

const sdkRevision = 'a3164f100155bcc4a8f2a1cb17f698eea8b7fd42';
const catalogRevision = 'd73da1b50e49be659de34e6dd7e6ca9794bc56e4';
const ui = 'tiktools-plugin-ui-4.5.0-experimental.0.tgz';
const sha256 = '8a18ddfd8276e4831bd9b8d8efdd26e1a55c880669a1ef0df46f8288c34bd70e';
// The detached host changes only the UI tarball, and the catalog's
// generated declarations also bring its tour engine up to the host pin.
const hostLock = '1aefd1bcec631c1395b2a194474732ccf9e288bfa82e6386242bc4af4433a306';
const catalogLock = '81f5057709fde34ecfa7bc585d3f1bb8974d6d181bd143da26b4fb8115afcd34';
const [sdkRepo, catalogRepo, bunPath] = process.argv.slice(2);
if (!sdkRepo || !catalogRepo || !bunPath || process.argv.length !== 5) {
  throw new Error('Expected SDK checkout, catalog checkout and path to Bun 1.4.4');
}
const catalogBun = resolve(bunPath);
if (Bun.version !== '1.5.0' || execFileSync(catalogBun, ['--version'], { encoding: 'utf8' }).trim() !== '1.4.4') {
  throw new Error('Use the host and catalog Bun versions declared in their manifests');
}
const repository = resolve(import.meta.dir, '../..');
const revision = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: repository, encoding: 'utf8' }).trim();
const stage = mkdtempSync(join(tmpdir(), 'tiktools-widget-sdk-'));
console.log('Disposable stage', stage, { revision, sdkRevision, catalogRevision, sha256 });

function snapshot(name: string, cwd: string, commit: string) {
  const dir = join(stage, name);
  const tar = join(stage, name + '.tar');
  mkdirSync(dir);
  execFileSync('git', ['archive', '--format=tar', '--output', tar, commit], { cwd });
  execFileSync('tar', ['-xf', tar, '-C', dir]);
  unlinkSync(tar);
  return dir;
}

const sdk = snapshot('sdk', sdkRepo, sdkRevision);
const catalog = snapshot('catalog', catalogRepo, catalogRevision);
const host = snapshot('host', repository, revision);
const vendor = join(host, 'vendor/tiktools-plugin-sdk');
const provenance = join(vendor, 'provenance.json');
const pins = JSON.parse(readFileSync(provenance, 'utf8'));
const archive = readFileSync(join(sdk, 'distribution', ui));
const guest = pins.packages['@tiktools/plugin-sdk'].file;
if (createHash('sha256').update(archive).digest('hex') !== sha256 ||
    !readFileSync(join(vendor, guest)).equals(readFileSync(join(sdk, 'distribution', guest)))) {
  throw new Error('SDK archive mismatch');
}
const old = pins.packages['@tiktools/plugin-ui'].file;
pins.revision = sdkRevision;
pins.packages['@tiktools/plugin-ui'] = { file: ui, sha256 };
writeFileSync(join(vendor, ui), archive);
writeFileSync(provenance, JSON.stringify(pins, null, 2) + '\n');
const manifest = join(host, 'package.json');
writeFileSync(manifest, readFileSync(manifest, 'utf8').replace(old, ui));

function run(cwd: string, ...args: string[]) {
  const bun = cwd === host ? process.execPath : catalogBun;
  const env = {
    ...process.env,
    PATH: dirname(bun) + ':' + process.env.PATH,
    TIKTOOLS_HOME: join(stage, 'profile'),
    TIKTOOLS_PLUGINS_REPO: catalog,
    TIKTOOLS_PLUGIN_SDK_DIR: sdk,
  };
  execFileSync(bun, args, { cwd, env, stdio: 'inherit' });
}

run(sdk, 'install', '--frozen-lockfile');
run(catalog, 'install', '--frozen-lockfile');
run(catalog, 'run', 'sync-sdk');
for (const cwd of [host, catalog]) {
  run(cwd, 'install', '--lockfile-only');
  const digest = createHash('sha256').update(readFileSync(join(cwd, 'bun.lock'))).digest('hex');
  if (digest !== (cwd === host ? hostLock : catalogLock)) {
    throw new Error('Unexpected staging dependency change. Review the lockfile before updating the pin.');
  }
  run(cwd, 'install', '--frozen-lockfile');
}
run(host, 'test', 'tests/bun/scripts/web-sdk-artifacts.test.ts');
run(host, 'run', 'build:plugin-ui-host-resources');
run(catalog, 'run', 'typecheck');
run(catalog, 'test', 'plugins/event-gateway/ui/src');
run(host, 'scripts/build/build-plugin.ts', '--plugin', 'event-gateway', '--debug', '--out', join(stage, 'out'));
