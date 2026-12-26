import { execFileSync } from 'node:child_process';
import { createHash, generateKeyPairSync, randomBytes, sign } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test as base } from '@playwright/test';
import { manager, Services } from './process.ts';

const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');
const secret = () => randomBytes(32).toString('hex');
const deadline = 5_000;

function signedCatalog() {
  const keys = generateKeyPairSync('ed25519');
  const key = keys.publicKey.export({ format: 'jwk' }).x;
  if (!key) throw Error('Missing fixture public key');
  const publishers = { fixture: Buffer.from(key, 'base64url').toString('hex') };
  const release = {
    publisher: 'fixture', plugin: 'demo-clock', version: [1, 2, 3],
    commit: 'a'.repeat(40), sha256: sha256('inert test fixture'),
  };
  const bytes = Buffer.from('minimal-cloud/release/v1\0' + JSON.stringify(release));
  const signature = sign(null, bytes, keys.privateKey).toString('hex');
  return { publishers, reviews: [{ release, signature, approved: true }] };
}

function backend(binary: string, directory: string, services: Services) {
  const tokens = { creator: secret(), viewer: secret() };
  const accounts = Object.entries(tokens).map(([owner, token]) => ({
    owner, token_sha256: sha256(token), recovery_key: secret(),
  }));
  const catalog = signedCatalog();

  async function start(name: 'original' | 'recovery') {
    const store = join(directory, name);
    execFileSync(binary, ['init', store], { timeout: deadline });
    const catalog_sha256 = execFileSync(binary, ['review', store], {
      input: JSON.stringify(catalog), encoding: 'utf8', timeout: deadline,
    }).trim();
    const origin = await services.start(binary, ['serve', store], {
      accounts, publishers: catalog.publishers, catalog_sha256,
    });
    // Keep credentials out of Playwright request metadata and restrict destinations to this child.
    return {
      request(owner: keyof typeof tokens, path: string, method = 'GET', body?: string) {
        // Native HTTP only. minimal-cloud rejects browser fetch metadata, including Node fetch's Sec-Fetch-Mode.
        return new Promise<Response>((resolve, reject) => {
          const client = request(origin + '/v1/' + path, {
            method, signal: AbortSignal.timeout(deadline),
            headers: { Authorization: 'Bearer ' + tokens[owner], 'Content-Type': 'application/json' },
          }, response => {
            const chunks: Buffer[] = [];
            response.on('data', chunk => chunks.push(chunk));
            response.on('error', reject);
            response.on('end', () => {
              const data = chunks.length ? Buffer.concat(chunks) : null;
              resolve(new Response(data, { status: response.statusCode }));
            });
          });
          client.on('error', reject);
          client.end(body);
        });
      },
      manager(editable: { id: string, schema: string }[]) {
        return services.start('bun', ['--no-env-file', manager], { origin, token: tokens.creator, editable });
      },
    };
  }
  return start;
}

export const test = base.extend<{ startBackend: ReturnType<typeof backend> }>({
  startBackend: async ({}, use) => {
    const binary = process.env.MANAGER_BACKEND_BINARY;
    if (!binary) throw Error('Use bun run e2e:backend to build the local backend.');
    const directory = await mkdtemp(join(tmpdir(), 'tiktools-backend-'));
    const services = new Services();
    try {
      await use(backend(binary, directory, services));
    } finally {
      try {
        await services.close();
      } finally {
        await rm(directory, { recursive: true, force: true });
      }
    }
  },
});
