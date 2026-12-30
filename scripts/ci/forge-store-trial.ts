// Local experiment for #430. The normal Forge launcher stays offline.
import { createProcessRunner } from '../lib/process-runner.ts';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { FORGE_TOOLCHAIN, resolveForgeInvocation, validateForgeRustc } from '../lib/forge-compiler.mjs';

const modes = ['writer', 'reader', 'warm', 'cold', 'outage'] as const;
type Mode = typeof modes[number];
const countsForRun = () => ({ puts: 0, hits: 0, misses: 0, heads: 0, written: 0, read: 0 });
const payloadLimit = 32 * 1024 * 1024;

export function trialStore(limit = payloadLimit) {
  const bucket = 'trial-' + crypto.randomUUID();
  const objects = new Map<string, Uint8Array<ArrayBuffer>>();
  let bytes = 0;
  let writable = false;
  let counts = countsForRun();
  const server = Bun.serve({
    hostname: '127.0.0.1',
    port: 0,
    maxRequestBodySize: limit,
    async fetch(request) {
      const key = new URL(request.url).pathname;
      if (!key.startsWith('/' + bucket + '/')) return new Response(null, { status: 403 });
      const method = request.method;
      if (method === 'PUT') {
        counts.puts++;
        const run = counts;
        if (!writable) return new Response(null, { status: 403 });
        const body = new Uint8Array(await request.arrayBuffer());
        if (run !== counts) return new Response(null, { status: 409 });
        const next = bytes - (objects.get(key)?.length ?? 0) + body.length;
        if (next > limit) return new Response(null, { status: 507 });
        objects.set(key, body);
        bytes = next;
        counts.written += body.length;
        return new Response(null, { headers: { etag: '"trial"' } });
      }
      if (method !== 'GET' && method !== 'HEAD') return new Response(null, { status: 405 });
      const content = objects.get(key);
      if (method === 'GET') {
        if (content) {
          counts.hits++;
          counts.read += content.length;
        } else counts.misses++;
      } else counts.heads++;
      if (!content) return new Response(null, { status: 404 });
      return new Response(method === 'HEAD' ? null : content, {
        headers: { 'content-length': String(content.length), etag: '"trial"', 'last-modified': new Date().toUTCString() },
      });
    },
  });
  return {
    bucket,
    endpoint: server.url.origin,
    begin(mode: Mode) {
      writable = mode === 'writer';
      counts = countsForRun();
    },
    report: () => ({ objects: objects.size, bytes, ...counts }),
    stop: () => server.stop(true),
  };
}

async function measure(root: string, store: ReturnType<typeof trialStore>, mode: Mode) {
  const offline = mode === 'cold' || mode === 'warm';
  const { executable, args, environment } = resolveForgeInvocation({
    args: ['test', '--locked', '-p', 'tiktools-aggregation'],
    root,
    environment: {
      PATH: process.env.PATH,
      HOME: homedir(),
      TIKTOOLS_FORGE_DIST: process.env.TIKTOOLS_FORGE_DIST ?? join(homedir(), '.forge'),
      TIKTOOLS_FORGE_STORE: '1',
      CARGO_HTTP_PROXY: 'http://127.0.0.1:1',
      CARGO_PROFILE_TEST_DEBUG: '0',
      CARGO_INCREMENTAL: '0',
    },
  });
  store.begin(mode);
  const env = {
    ...environment,
    CARGO_TARGET_DIR: join(root, mode + '-target'),
    CARGO_BUILD_BUILD_DIR: join(root, mode + '-build'),
    FORGE_HOME: join(root, mode === 'warm' ? 'writer' : mode),
    FORGE_OFFLINE: offline ? '1' : '0',
    FORGE_STORE_S3_BUCKET: store.bucket,
    FORGE_STORE_S3_REGION: 'us-east-1',
    FORGE_STORE_S3_ENDPOINT: store.endpoint,
    FORGE_STORE_S3_PATH_STYLE: 'true',
    FORGE_STORE_S3_TIMEOUT_SECS: '2',
    FORGE_STORE_S3_ACCESS_KEY_ID: crypto.randomUUID(),
    FORGE_STORE_S3_SECRET_ACCESS_KEY: crypto.randomUUID(),
    FORGE_STORE_S3_READ_ONLY: String(mode !== 'writer'),
  };
  const start = performance.now();
  const runner = createProcessRunner({ cwd: process.cwd(), env });
  const { code: exit, stdout: out, stderr: err } = await runner.capture([
    'timeout', '--kill-after=5s', '240s', executable, ...args,
  ]);
  const seconds = Number(((performance.now() - start) / 1000).toFixed(2));
  const log = Bun.stripANSI(out + '\n' + err);
  const tests = [...log.matchAll(/test result: ok\. (\d+) passed/gu)].reduce((n, m) => n + Number(m[1]), 0);
  const units = log.match(/forge: (\d+) units? from the store.*?, (\d+) compiled/u);
  if (exit !== 0 || !tests || !units) throw new Error(mode + ' failed or missing test or Forge results, exit ' + exit);
  const reused = Number(units[1]);
  const traffic = store.report();
  if (mode !== 'writer' && traffic.puts) throw new Error('Unexpected write attempt');
  if (offline && (traffic.hits || traffic.misses || traffic.heads)) throw new Error('Unexpected network activity');
  if (mode === 'writer' && !traffic.written) throw new Error('Empty store after publishing');
  if (mode === 'reader' && (!traffic.read || !reused)) throw new Error('No remote reuse');
  if (mode === 'warm' && !reused) throw new Error('No local reuse');
  console.log(JSON.stringify({ mode, seconds, tests, reused, compiled: Number(units[2]), ...traffic }));
  return tests;
}

if (import.meta.main) {
  validateForgeRustc(execFileSync('rustup', ['run', FORGE_TOOLCHAIN, 'rustc', '-vV'], { encoding: 'utf8' }));
  const root = mkdtempSync(join(tmpdir(), 'forge-store-'));
  let store: ReturnType<typeof trialStore> | undefined;
  try {
    store = trialStore();
    const totals = new Set();
    for (const mode of modes) {
      if (mode === 'outage') await store.stop();
      totals.add(await measure(root, store, mode));
    }
    if (totals.size !== 1) throw new Error('Test count changed across runs');
  } finally {
    await store?.stop();
    rmSync(root, { recursive: true, force: true });
  }
}
