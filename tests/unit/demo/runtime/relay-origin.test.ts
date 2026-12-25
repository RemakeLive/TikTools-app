import { expect, it } from 'vitest';
import { relayCsp, relayOrigin, TRANSITIONAL_RELAY } from '@demo/runtime/relay-origin.ts';

it('uses one origin for relay requests and both CSP transports', () => {
  const origin = relayOrigin('https://relay.example.test/');
  expect(origin).toBe('https://relay.example.test');
  expect(relayCsp("connect-src 'none'; img-src 'self'", origin))
    .toBe("connect-src https://relay.example.test wss://relay.example.test; img-src 'self'");
  expect(relayOrigin()).toBe(TRANSITIONAL_RELAY);
  expect(() => relayCsp('', origin)).toThrow();
});

it.each(['http://relay.test', 'https://user@relay.test', 'https://relay.test/api',
  'https://relay.test?x', 'https://relay.test#fragment', 'https://*.test', ''])(
  'rejects invalid relay origin %s', origin => expect(() => relayOrigin(origin)).toThrow(),
);
