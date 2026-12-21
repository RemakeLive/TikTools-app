/** Create a local Ed25519-signed LIVE provider package or export its trust key. */
import { createHash, createPrivateKey, createPublicKey, sign } from 'node:crypto';
import { constants, createReadStream } from 'node:fs';
import { chmod, copyFile, mkdir, open, rm, rmdir, stat, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const manifestName = 'provider.json';
const signatureName = 'provider.sig';
const maxManifestBytes = 64 * 1024;
const maxKeyBytes = 16 * 1024;
const maxExecutableBytes = 256 * 1024 * 1024;
const identifier = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$/;
const device = /^(con|prn|aux|nul|com[0-9]|lpt[0-9])$/i;
const fields = new Set([
  'schemaVersion', 'id', 'name', 'version', 'protocol', 'executable',
  'target', 'sha256', 'capabilities', 'authentication',
]);

export function providerTarget(platform = process.platform, arch = process.arch) {
  const os = { win32: 'windows', linux: 'linux', darwin: 'macos' }[platform];
  const cpu = { x64: 'x86_64', arm64: 'aarch64', ia32: 'x86' }[arch];
  if (!os || !cpu) throw new Error('cannot determine a supported native provider target');
  return `${os}-${cpu}`;
}

function filename(value) {
  return typeof value === 'string' && identifier.test(value) &&
    !value.endsWith('.') && !device.test(value.split('.')[0]);
}

async function readBounded(path, maxBytes, label) {
  const file = await open(path, 'r');
  try {
    const info = await file.stat();
    if (!info.isFile() || info.size > maxBytes) throw new Error(`invalid or oversized ${label}`);
    const bytes = await file.readFile();
    if (bytes.length > maxBytes) throw new Error(`invalid or oversized ${label}`);
    return bytes;
  } finally {
    await file.close();
  }
}

async function loadTemplate(path, target) {
  const bytes = await readBounded(path, maxManifestBytes, 'provider manifest');
  let manifest;
  try {
    manifest = JSON.parse(bytes);
  } catch {
    throw new Error('provider manifest must be JSON');
  }
  if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest) ||
      Object.keys(manifest).some((field) => !fields.has(field)) ||
      manifest.schemaVersion !== 1 || manifest.protocol !== 1 ||
      !filename(manifest.id) || manifest.id.toLowerCase() !== manifest.id ||
      !filename(manifest.executable) ||
      [manifestName, signatureName].includes(manifest.executable.toLowerCase()) ||
      typeof manifest.version !== 'string' || typeof manifest.name !== 'string') {
    throw new Error('invalid provider manifest fields');
  }
  if (manifest.target !== undefined && manifest.target !== target) {
    throw new Error(`provider manifest target differs from this build host (${target})`);
  }
  return manifest;
}

async function loadPrivateKey(path) {
  const keyBytes = await readBounded(path, maxKeyBytes, 'private key');
  try {
    const key = createPrivateKey({ key: keyBytes, format: 'pem' });
    if (key.asymmetricKeyType === 'ed25519') return key;
  } catch {
    // OpenSSL diagnostics are unnecessary for the caller and can include
    // input-dependent details. Keep the private key out of diagnostics.
  } finally {
    keyBytes.fill(0);
  }
  throw new Error('an unencrypted Ed25519 private key in PEM format is required');
}

/** Write the 32 raw key bytes expected by the local provider trust store. */
export async function exportProviderPublicKey(privateKey, output) {
  const key = await loadPrivateKey(privateKey);
  const { x } = createPublicKey(key).export({ format: 'jwk' });
  const raw = Buffer.from(x, 'base64url');
  if (raw.length !== 32) throw new Error('invalid Ed25519 public key length');
  await writeFile(output, raw, { flag: 'wx', mode: 0o644 });
}

async function hashExecutable(path) {
  const hash = createHash('sha256');
  let length = 0;
  for await (const chunk of createReadStream(path)) {
    length += chunk.length;
    if (length > maxExecutableBytes) throw new Error('provider executable is too large');
    hash.update(chunk);
  }
  if (length === 0) throw new Error('provider executable is empty');
  return hash.digest('hex');
}

export async function signProviderPackage(manifestPath, executable, privateKey, output) {
  const target = providerTarget();
  const manifest = await loadTemplate(manifestPath, target);
  const key = await loadPrivateKey(privateKey);
  const binary = await stat(executable);
  if (!binary.isFile() || binary.size === 0 || binary.size > maxExecutableBytes) {
    throw new Error('provider executable must be a nonempty regular file within the size limit');
  }
  const basename = process.platform === 'win32' && !manifest.executable.toLowerCase().endsWith('.exe')
    ? `${manifest.executable}.exe` : manifest.executable;
  const binaryPath = join(output, basename);
  const signedManifestPath = join(output, manifestName);
  const signaturePath = join(output, signatureName);

  // A fresh directory prevents accidental key, manifest, or release overwrite.
  await mkdir(output);
  try {
    await copyFile(executable, binaryPath, constants.COPYFILE_EXCL);
    if (process.platform !== 'win32') await chmod(binaryPath, 0o755);
    const sha256 = await hashExecutable(binaryPath);
    const bytes = Buffer.from(`${JSON.stringify({ ...manifest, target, sha256 }, null, 2)}\n`);
    if (bytes.length > maxManifestBytes) throw new Error('signed provider manifest is too large');
    await writeFile(signedManifestPath, bytes, { flag: 'wx' });
    await writeFile(signaturePath, sign(null, bytes, key), { flag: 'wx' });
  } catch (error) {
    for (const path of [signaturePath, signedManifestPath, binaryPath]) {
      await rm(path, { force: true }).catch(() => {});
    }
    await rmdir(output).catch(() => {});
    throw error;
  }
}

const usage = [
  'Usage',
  '  node scripts/release/sign-provider-package.mjs sign <provider.json> <executable> <private.pem> <new-directory>',
  '  node scripts/release/sign-provider-package.mjs public-key <private.pem> <new-file.pub>',
].join('\n');

async function main(args) {
  if (args.length === 1 && args[0] === '--help') {
    console.log(usage);
  } else if (args.length === 5 && args[0] === 'sign') {
    await signProviderPackage(...args.slice(1));
  } else if (args.length === 3 && args[0] === 'public-key') {
    await exportProviderPublicKey(...args.slice(1));
  } else {
    throw new Error(usage);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    await main(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
