import { expect, it } from 'vitest';
import { relayCsp, relayOrigin } from '@demo/runtime/relay-origin.ts';

const policy = "connect-src 'none'; img-src 'self'";

it('keeps relay networking disabled without a local server', () => {
  expect(relayOrigin()).toBe('');
  expect(relayCsp(policy, relayOrigin())).toBe(policy);
  expect(() => relayCsp('', '')).toThrow();
});

it('allows only the selected loopback port for both transports', () => {
  const origin = relayOrigin('http://127.0.0.1:8123/');
  expect(origin).toBe('http://127.0.0.1:8123');
  expect(relayCsp(policy, origin))
    .toBe("connect-src http://127.0.0.1:8123 ws://127.0.0.1:8123; img-src 'self'");
});

it.each(['http://relay.test', 'https://relay.test', 'http://127.0.0.1:8123/api',
  'http://127.0.0.1:8123?x', 'http://127.0.0.1:8123#fragment', 'http://127.0.0.1:0',
  'http://127.0.0.1:8123@other.test', 'http://user@127.0.0.1:8123', 'http://127.1:8123', ''])(
  'rejects invalid relay origin %s', origin => expect(() => relayOrigin(origin)).toThrow(),
);

it('allows only the official HTTPS relay on explicit opt-in', () => {
  const origin = relayOrigin('https://live.remakelive.stream/');
  expect(origin).toBe('https://live.remakelive.stream');
  expect(relayCsp(policy, origin)).toBe("connect-src https://live.remakelive.stream wss://live.remakelive.stream; img-src 'self'");
  for (const rejected of ['https://live.remakelive.stream:8443','https://live.remakelive.stream/api','https://live.remakelive.stream.evil.test','https://user@live.remakelive.stream','http://live.remakelive.stream']) {
    expect(() => relayOrigin(rejected)).toThrow();
  }
});
