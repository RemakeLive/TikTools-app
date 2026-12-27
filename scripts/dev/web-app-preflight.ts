import { allowedServiceOrigin, DEFAULT_WEB_BACKEND_ORIGIN, webBackendOrigin } from '../../src/web/web-app/origins.ts';
import { siteConfig } from '../lib/site-config.ts';

const usage = 'Usage: bun scripts/dev/web-app-preflight.ts --public | --backend http://127.0.0.1:PORT --site http://127.0.0.1:PORT';
const timeoutMs = 10_000;
const deniedOrigin = 'https://unlisted.invalid';
type Transport = (url: string, init: RequestInit) => Promise<Response>;

function origins(args: string[]) {
  // Ignore ambient build overrides. A public probe requires an explicit flag.
  const pages = siteConfig({}).origin;
  if (args.length === 1 && args[0] === '--public') {
    return { backend: webBackendOrigin(DEFAULT_WEB_BACKEND_ORIGIN), site: pages };
  }
  const [backendFlag, server, siteFlag, client] = args;
  if (args.length === 4 && backendFlag === '--backend' && server && siteFlag === '--site' && client) {
    try {
      const backend = webBackendOrigin(server);
      const site = allowedServiceOrigin(client, pages);
      if (backend !== DEFAULT_WEB_BACKEND_ORIGIN && site !== pages && backend !== site) {
        return { backend, site };
      }
    } catch {
      // URL parser errors may contain the original input.
    }
  }
  throw new Error(usage);
}

function allows(headers: Headers, name: string, token: string): boolean {
  const methods = name === 'access-control-allow-methods';
  return headers.get(name)?.split(',').some(value =>
    methods ? value.trim() === token : value.trim().toLowerCase() === token) ?? false;
}

export async function checkWebAppPreflight(args: string[], request: Transport): Promise<void> {
  const { backend, site } = origins(args);
  const checks = [
    ['POST', '/v1/register', site],
    ['POST', '/v1/session', site],
    ['GET', '/v1/documents', site],
    ['GET', '/v1/catalog', site],
    ['DELETE', '/v1/session', site],
    ['POST', '/v1/session', deniedOrigin],
    ['POST', '/v1/register', deniedOrigin],
  ] as const;
  for (const [method, path, origin] of checks) {
    const denied = origin === deniedOrigin;
    const label = `${method} ${path}${denied ? ' (unlisted origin)' : ''}`;
    const requested = method === 'POST' ? ['content-type'] : ['authorization', 'content-type'];
    let response: Response;
    try {
      response = await request(backend + path, {
        method: 'OPTIONS',
        credentials: 'omit',
        redirect: 'error',
        signal: AbortSignal.timeout(timeoutMs),
        headers: {
          Origin: origin,
          'Access-Control-Request-Method': method,
          'Access-Control-Request-Headers': requested.join(', '),
        },
      });
    } catch {
      throw new Error(`${label} preflight failed (network, timeout or redirect)`);
    }
    const expected = denied ? 403 : 204;
    if (response.redirected) throw new Error(`${label} preflight followed a redirect`);
    if (response.status !== expected) {
      throw new Error(`${label} preflight expected HTTP ${expected}, received ${response.status}`);
    }
    const { headers } = response;
    if (headers.get('access-control-allow-origin') !== (denied ? null : origin)) {
      throw new Error(`${label} preflight returned an unexpected Access-Control-Allow-Origin`);
    }
    if (denied) continue;
    if (!allows(headers, 'access-control-allow-methods', method)) {
      throw new Error(`${label} preflight did not allow ${method}`);
    }
    for (const header of requested) {
      if (!allows(headers, 'access-control-allow-headers', header)) {
        throw new Error(`${label} preflight did not allow ${header}`);
      }
    }
  }
}

if (import.meta.main) {
  try {
    await checkWebAppPreflight(process.argv.slice(2), fetch);
    console.log('Web app preflights passed for registration, sign-in, workspace loading, sign-out and unlisted origin rejection.');
  } catch (error) {
    console.error(error instanceof Error ? error.message : 'Web app preflight failed');
    process.exitCode = 1;
  }
}
