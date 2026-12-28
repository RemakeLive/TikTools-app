import { describe, expect, test } from 'vitest';
import { overlayPlayerUrl } from '@/web-app/api/backend-client.ts';

describe('overlay player URL', () => {
  test('carries a read-only token and never a session bearer', () => {
    const url = overlayPlayerUrl('read-token', 'http://127.0.0.1:4180', 'http://127.0.0.1:4175/remakelive-studio/app/');
    expect(url).toContain('overlay.html#');
    expect(new URL(url).search).toBe('');
    expect(url).toContain('token=read-token');
    expect(url).toContain('relay=');
    expect(url).not.toContain('Bearer');
    expect(url).not.toContain('session');
  });
});
