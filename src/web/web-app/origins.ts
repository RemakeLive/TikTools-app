/** Official hosted origins and the loopback overrides used by E2E mocks. */

export const DEFAULT_WEB_BACKEND_ORIGIN = 'https://remakebackend-production-a872.up.railway.app';
export const DEFAULT_LIVE_RELAY_ORIGIN = 'https://live.remakelive.stream';
export const DESKTOP_DOWNLOAD_URL = 'https://github.com/RemakeLive/TikTools-app/releases';

export function allowedServiceOrigin(value: string, official: string): string {
  const url = new URL(value);
  if (url.origin === official && (value === official || value === official + '/')) return official;
  if (url.protocol !== 'http:' || url.hostname !== '127.0.0.1' || !url.port || url.port === '0'
    || (value !== url.origin && value !== url.origin + '/')) {
    throw new Error(`Expected ${official} or http://127.0.0.1:<port>`);
  }
  return url.origin;
}

function viteOverride(name: 'VITE_TIKTOOLS_WEB_BACKEND' | 'VITE_TIKTOOLS_WEB_LIVE' | 'VITE_TIKTOOLS_WEB_OVERLAY'): string {
  const env = import.meta.env;
  if (!env) return '';
  const value = env[name];
  return typeof value === 'string' ? value : '';
}

export function webBackendOrigin(override = viteOverride('VITE_TIKTOOLS_WEB_BACKEND')): string {
  return allowedServiceOrigin(override || DEFAULT_WEB_BACKEND_ORIGIN, DEFAULT_WEB_BACKEND_ORIGIN);
}

export function liveRelayOrigin(override = viteOverride('VITE_TIKTOOLS_WEB_LIVE')): string {
  return allowedServiceOrigin(override || DEFAULT_LIVE_RELAY_ORIGIN, DEFAULT_LIVE_RELAY_ORIGIN);
}

export function overlayRelayOrigin(override = viteOverride('VITE_TIKTOOLS_WEB_OVERLAY')): string {
  return allowedServiceOrigin(override || webBackendOrigin(), DEFAULT_WEB_BACKEND_ORIGIN);
}

export function socketOrigin(httpOrigin: string): string {
  const url = new URL(httpOrigin);
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
  return url.origin;
}

export function webAppCsp(html: string, backend: string, live: string, overlay: string): string {
  const connect = ["'self'", backend, socketOrigin(backend), live, socketOrigin(live), overlay, socketOrigin(overlay)];
  const unique = [...new Set(connect)];
  const directive = "connect-src 'none';";
  if (html.split(directive).length !== 2) throw new Error('Expected one web-app connect-src directive');
  return html.replace(directive, `connect-src ${unique.join(' ')};`);
}
