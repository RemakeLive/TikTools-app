import { describe, expect, test } from 'bun:test';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

import { assertWidgetBundle, GATEWAY_WIDGET_KINDS } from '@repo/scripts/lib/gateway-widgets.ts';

function sandbox(): Promise<string> {
  return mkdtemp(join(tmpdir(), 'tiktools-gateway-widgets-'));
}

describe('assertWidgetBundle', () => {
  test('requires each widget entry and its import map dependencies', async () => {
    const dir = await sandbox();
    try {
      for (const kind of GATEWAY_WIDGET_KINDS) {
        await mkdir(join(dir, kind), { recursive: true });
        await writeFile(join(dir, kind, 'index.html'), '<html></html>');
        await writeFile(join(dir, kind, 'vue.js'), 'export {}');
        await writeFile(join(dir, kind, 'animejs.js'), 'export {}');
      }
      await assertWidgetBundle(dir);
      await rm(join(dir, 'gift', 'vue.js'));
      await expect(assertWidgetBundle(dir)).rejects.toThrow('gift/vue.js');
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  test('fails loudly naming every missing widget', async () => {
    const dir = await sandbox();
    try {
      await mkdir(join(dir, 'follow'), { recursive: true });
      await writeFile(join(dir, 'follow', 'index.html'), '<html></html>');
      const failure = await assertWidgetBundle(dir).then(
        () => null,
        (error: unknown) => (error instanceof Error ? error : new Error(String(error))),
      );
      expect(failure).not.toBeNull();
      for (const kind of GATEWAY_WIDGET_KINDS) {
        if (kind === 'follow') {
          expect(failure?.message).not.toContain('follow/index.html');
        } else {
          expect(failure?.message).toContain(`${kind}/index.html`);
        }
      }
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  test('rejects a directory in place of a widget entry page', async () => {
    const dir = await sandbox();
    try {
      await mkdir(join(dir, 'follow', 'index.html'), { recursive: true });
      await expect(assertWidgetBundle(dir)).rejects.toThrow('follow/index.html');
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  test('fails on an empty directory', async () => {
    const dir = await sandbox();
    try {
      await expect(assertWidgetBundle(dir)).rejects.toThrow('follow/index.html');
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
