import type { JsonValue } from '../shared/json.ts';

/** Prefix for host-resolved plugin option sources. */
export const OPTION_SOURCE_PREFIX = 'plugin-action-options:';

/**
 * Host-owned, read-only gift catalog source. Resolved internally from the
 * persisted `gifts.list` catalog — never through a plugin-controlled fetch.
 * The only `host.*` source; the resolver and the validators below reject
 * anything else under the prefix.
 */
export const HOST_GIFTS_SOURCE = 'host.gifts';

/** True for allowlisted host-owned option sources (only `host.gifts` today). */
export function isHostOptionSource(source: string): boolean {
  return source === HOST_GIFTS_SOURCE;
}

/** Builds the canonical option source id for an action type field. */
export function optionSourceId(actionType: string, field: string): string {
  return `${OPTION_SOURCE_PREFIX}${actionType}:${field}`;
}

/** Splits a canonical option source id into action type and field. */
export function parseOptionSourceId(source: string): { actionType: string; field: string } | undefined {
  if (!source.startsWith(OPTION_SOURCE_PREFIX)) return undefined;
  const rest = source.slice(OPTION_SOURCE_PREFIX.length);
  const separator = rest.indexOf(':');
  if (separator <= 0 || separator !== rest.lastIndexOf(':')) return undefined;
  const actionType = rest.slice(0, separator);
  const field = rest.slice(separator + 1);
  if (!actionType || !field) return undefined;
  return { actionType, field };
}

const TOKEN_PATTERN = /^[a-z][a-z0-9._-]{0,127}$/;
const FIELD_PATTERN = /^[a-zA-Z][a-zA-Z0-9._-]{0,127}$/;

/**
 * Normalizes an `optionsFrom` marker to a requestable source id. Accepts the
 * canonical string plus the object form
 * `{ source: 'plugin-action-options', actionType, field }`. A page-supplied
 * `optionsUrl` is deliberately ignored: only manifest-declared endpoints are
 * ever fetched, so the WebView cannot steer the host at arbitrary URLs.
 * The `host.*` namespace is allowlisted, not token-matched: only
 * `host.gifts` (string or `{ source: 'host.gifts' }`) passes, everything
 * else under the prefix fails closed — mirroring the Rust validator.
 */
export function normalizeOptionsFrom(value: JsonValue | undefined): string | undefined {
  if (typeof value === 'string') {
    const source = value.trim();
    if (!source || source.length > 256) return undefined;
    if (isHostOptionSource(source)) return source;
    if (source.startsWith('host.')) return undefined;
    if (TOKEN_PATTERN.test(source)) return source;
    const parsed = parseOptionSourceId(source);
    if (!parsed) return undefined;
    if (!TOKEN_PATTERN.test(parsed.actionType) || !FIELD_PATTERN.test(parsed.field)) return undefined;
    return source;
  }
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    if (value.source === HOST_GIFTS_SOURCE) return HOST_GIFTS_SOURCE;
    if (value.source !== 'plugin-action-options') return undefined;
    const actionType = value.actionType;
    const field = value.field;
    if (typeof actionType !== 'string' || typeof field !== 'string') return undefined;
    if (!TOKEN_PATTERN.test(actionType) || !FIELD_PATTERN.test(field)) return undefined;
    return optionSourceId(actionType, field);
  }
  return undefined;
}
