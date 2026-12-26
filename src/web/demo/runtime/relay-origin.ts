// An unconfigured demo stays entirely fictional, including old ?live=1 links.
export function relayOrigin(override?: string): string {
  if (override === undefined) return '';
  const url = new URL(override);
  if (url.protocol !== 'http:' || url.hostname !== '127.0.0.1' || !url.port || url.port === '0'
    || (override !== url.origin && override !== url.origin + '/')) {
    throw new Error('Expected http://127.0.0.1:<port> for the local demo relay');
  }
  return url.origin;
}

export function relayCsp(html: string, origin: string): string {
  const directive = "connect-src 'none';";
  if (html.split(directive).length !== 2) throw new Error('Expected one demo relay CSP directive');
  if (!origin) return html;
  const local = relayOrigin(origin);
  return html.replace(directive, `connect-src ${local} ws://${new URL(local).host};`);
}
