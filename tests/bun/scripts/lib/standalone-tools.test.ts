import { expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { checkToolchainTarget, standaloneTool, tools, verifyTool } from '../../../../scripts/lib/standalone-tools.ts';
import pins from '../../../../scripts/tools.lock.json';

test('both supported hosts have a digest for every standalone executable', () => {
  expect(pins.tag).toMatch(/^tools-v\d+\.\d+\.\d+$/);
  const hashes: Record<string, string> = pins.sha256;
  for (const tool of tools) {
    for (const suffix of ['linux-x64', 'win32-x64.exe']) {
      expect(hashes[`${tool}-${suffix}`]).toMatch(/^[0-9a-f]{64}$/);
    }
  }
});

test('rejects tampering with an already cached executable', () => {
  const file = Buffer.from('release');
  const digest = createHash('sha256').update(file).digest('hex');
  verifyTool(file, digest);
  expect(() => verifyTool(Buffer.from('changed'), digest)).toThrow('SHA-256');
});

test('source builds do not require release downloads', async () => {
  expect(await standaloneTool('tiktools-plugin', false)).toBeUndefined();
});

test('cross-packaging requires a toolchain for the requested platform', () => {
  const target = process.platform === 'linux' ? 'windows-x86_64' : 'linux-x86_64';
  expect(() => checkToolchainTarget(target)).toThrow('RELEASE_TOOLCHAIN_BINARY');
});
