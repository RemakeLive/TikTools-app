import { join } from 'node:path';
import { isPlainRecord } from '@/shared/api/control-wire.ts';
import { normalizeLocale } from '@/shared/i18n/supported-locales.ts';
import { desktopStageSettings, readStageSettings } from '@/web-app/stage-document.ts';
import { defaultTrigger, triggers } from '@/web-app/stage-live.ts';
import { actionGateway } from './stage-local-actions.ts';
import { readStageLines } from './stage-local-lines.ts';

// The pinned SDK ships its loopback gateway in the CLI beside dist/index.js.
interface LocalGateway {
  url: string;
  subscribe?(headers: Headers): Response;
  publish(frame: unknown): void;
  close(): void;
}

const page = (embed: boolean) => `<!doctype html><html${embed ? ' data-embed' : ''}><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>RemakeLive Studio · Stage Alerts</title><link rel="stylesheet" href="/stage-local-player.css">
<style>body{margin:0;overflow:hidden}main{position:absolute;left:12px;bottom:12px;width:min(640px,calc(100% - 24px));font:14px system-ui}</style>
</head><body><main></main><script type="module" src="/stage-local-player.js"></script></body></html>`;

export function stageConfig(input: unknown, selected?: string) {
  if (!isPlainRecord(input)) return;
  const wrapped = isPlainRecord(input.document);
  const document = wrapped ? input.document : input;
  if (!isPlainRecord(document) || (wrapped && input.id !== document.local_id)) return;
  const settings = !wrapped && typeof input.document === 'string' ? desktopStageSettings(input)
    : typeof document.local_id === 'string' ? readStageSettings(document, document.local_id) : undefined;
  const trigger = selected === 'actions' ? selected : selected === undefined
    ? defaultTrigger(document.stage) : triggers.find(id => id === selected);
  if (settings && trigger) return { settings, trigger };
}

// A single canonical origin, never a CSP expression, wildcard, URL path or list.
function frameAncestor(value?: string) {
  if (value === undefined) return "'none'";
  const target = URL.parse(value);
  if (target && target.origin === value && (
    (target.protocol === 'https:' && /^[a-z0-9.-]+$/.test(target.hostname))
    || (target.protocol === 'http:' && target.port && ['localhost', '127.0.0.1'].includes(target.hostname))
  )) return target.origin;
  throw Error('Expected one trusted HTTPS origin or loopback origin with port');
}

export async function startLocalStage(input: unknown, selected?: string, embedOrigin?: string) {
  const ancestor = frameAncestor(embedOrigin);
  const config = stageConfig(input, selected);
  if (!config) throw Error('Expected Stage Alerts settings and gift, follow, chat or actions');
  const bundle = await Bun.build({
    entrypoints: [join(import.meta.dir, 'stage-local-player.ts')], target: 'browser', minify: true,
    define: { 'process.env.NODE_ENV': '"production"' },
  });
  if (!bundle.success) throw Error('Could not build local Stage player');
  const assets = new Map(bundle.outputs.map(asset => [asset.path.slice(1), asset]));
  let gateway: LocalGateway;
  let source: URL | undefined;
  const renderer = Bun.serve({
    hostname: '127.0.0.1', port: 0, development: false, maxRequestBodySize: 1024,
    fetch(request, server) {
      const host = '127.0.0.1:' + server.port;
      const from = request.headers.get('origin');
      if (!source || request.method !== 'GET' || request.headers.get('host') !== host
        || (from && from !== 'http://' + host)) return new Response(null, { status: 403 });
      const headers = new Headers({
        'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer',
        'X-Content-Type-Options': 'nosniff', 'Cross-Origin-Resource-Policy': 'same-origin',
        'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; "
          + `img-src data:; frame-ancestors ${ancestor}; base-uri 'none'; form-action 'none'; connect-src 'self' ${source.origin}`,
      });
      const path = new URL(request.url).pathname;
      if (path === '/settings' || path === '/actions') {
        const key = new URLSearchParams(source.hash.slice(1)).get('key');
        if (request.headers.get('authorization') !== 'Bearer ' + key) return new Response(null, { status: 401 });
        if (path === '/actions') {
          if (!gateway.subscribe) return new Response(null, { status: 404 });
          server.timeout(request, 0);
          return gateway.subscribe(headers);
        }
        return Response.json({ ...config, origin: source.origin }, { headers });
      }
      if (path === '/') {
        headers.set('Content-Type', 'text/html; charset=utf-8');
        return new Response(page(embedOrigin !== undefined), { headers });
      }
      const asset = assets.get(path);
      return asset ? new Response(asset, { headers }) : new Response(null, { status: 404 });
    },
  });
  const origin = 'http://127.0.0.1:' + renderer.port;
  try {
    if (config.trigger === 'actions') gateway = actionGateway(origin, config.settings);
    else {
      const sdk = await import(new URL('../local.mjs', import.meta.resolve('@tiktools/overlay-sdk')).href);
      gateway = await sdk.startProxy({ origin });
    }
    source = new URL(gateway.url);
    const locale = normalizeLocale(Intl.DateTimeFormat().resolvedOptions().locale) ?? 'en';
    return {
      url: origin + '/' + source.hash + '&locale=' + locale,
      publish: gateway.publish,
      close() {
        gateway.close();
        return renderer.stop(true);
      },
    };
  } catch (error) {
    await renderer.stop(true);
    throw error;
  }
}

export function forwardEvents(chunks: AsyncIterable<string>, publish: LocalGateway['publish']) {
  return readStageLines(chunks, frame => {
    // A streak only starts a scene on its final update, as on the hosted feed.
    const event = isPlainRecord(frame) && frame.topic === 'live.event' && isPlainRecord(frame.data)
      ? frame.data.event : undefined;
    if (isPlainRecord(event) && event.type === 'live.gift' && isPlainRecord(event.data)
      && event.data.streakable && !event.data.repeatEnd) return;
    publish(frame);
  }, 1024 * 1024);
}

async function main() {
  const [file, trigger, ...rest] = process.argv.slice(2);
  if (!file || rest.length || !process.stderr.isTTY) throw Error('Expected a private terminal and file path');
  const input = Bun.file(file);
  if (!input.size || input.size > 64 * 1024) throw Error('Expected a nonempty JSON document up to 64 KiB');
  const stage = await startLocalStage(await input.json(), trigger, process.env.STAGE_EMBED_ORIGIN);
  try {
    console.error('Private OBS browser source (do not share): ' + stage.url);
    await forwardEvents(Bun.stdin.stream().pipeThrough(new TextDecoderStream()), stage.publish);
  } finally {
    await stage.close();
  }
}

if (import.meta.main) {
  await main().catch(() => {
    console.error('Check the private terminal, Stage Alerts export and optional STAGE_EMBED_ORIGIN.');
    console.error('tiktools api events --topics live.event | bun scripts/dev/stage-local.ts FILE [gift|follow|chat]');
    console.error('tiktools api events --topics plugin.event | bun scripts/dev/stage-local.ts FILE actions');
    process.exitCode = 1;
  });
}
