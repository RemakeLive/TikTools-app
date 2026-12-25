// Transitional fallback for #181. Keep it until the project-owned relay
// passes connect, snapshot and live socket checks on the published demo.
export const TRANSITIONAL_RELAY = 'https://ttl-live-signer.nglmercer.workers.dev';

export function relayOrigin(override = TRANSITIONAL_RELAY): string {
  const url = new URL(override);
  if (url.protocol !== 'https:' || !/^[a-z0-9.-]+$/i.test(url.hostname)
    || (override !== url.origin && override !== url.origin + '/')) {
    throw new Error('Expected a standalone HTTPS relay origin');
  }
  return url.origin;
}

export function relayCsp(html: string, origin: string): string {
  const https = relayOrigin(origin);
  const directive = "connect-src 'none';";
  if (html.split(directive).length !== 2) throw new Error('Expected one demo relay CSP directive');
  return html.replace(directive, `connect-src ${https} wss://${new URL(https).host};`);
}
