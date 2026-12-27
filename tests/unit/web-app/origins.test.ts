import { describe, expect, test } from 'vitest';
import {
  allowedServiceOrigin,
  DEFAULT_LIVE_RELAY_ORIGIN,
  DEFAULT_WEB_BACKEND_ORIGIN,
  webAppCsp,
} from '@/web-app/origins.ts';

describe('web app origins', () => {
  test('accept the official HTTPS origins and loopback mocks', () => {
    expect(allowedServiceOrigin(DEFAULT_WEB_BACKEND_ORIGIN, DEFAULT_WEB_BACKEND_ORIGIN))
      .toBe(DEFAULT_WEB_BACKEND_ORIGIN);
    expect(allowedServiceOrigin(DEFAULT_LIVE_RELAY_ORIGIN, DEFAULT_LIVE_RELAY_ORIGIN))
      .toBe(DEFAULT_LIVE_RELAY_ORIGIN);
    expect(allowedServiceOrigin('http://127.0.0.1:4180', DEFAULT_WEB_BACKEND_ORIGIN))
      .toBe('http://127.0.0.1:4180');
  });

  test('reject credentialed, pathed or foreign origins', () => {
    expect(() => allowedServiceOrigin('https://evil.test', DEFAULT_WEB_BACKEND_ORIGIN)).toThrow();
    expect(() => allowedServiceOrigin(`${DEFAULT_WEB_BACKEND_ORIGIN}/v1`, DEFAULT_WEB_BACKEND_ORIGIN)).toThrow();
  });

  test('inject relay connect-src values into the web app CSP', () => {
    const html = "connect-src 'none';";
    const csp = webAppCsp(html, 'http://127.0.0.1:4180', 'http://127.0.0.1:4180', 'http://127.0.0.1:4180');
    expect(csp).toContain('http://127.0.0.1:4180');
    expect(csp).toContain('ws://127.0.0.1:4180');
  });
});
