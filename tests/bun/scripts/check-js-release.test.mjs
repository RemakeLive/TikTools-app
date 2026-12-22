import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { checkRelease } from '../../../scripts/ci/check-js-release.mjs';

function sample() {
  const binary = 'test-platform-runtime';
  const digest = value => createHash('sha256').update(value).digest('hex');
  const lock = 'runtimes.lock';
  const files = { [binary]: 'binary', 'runtime.pub': 'key', 'runtimes.lock.minisig': 'signature' };
  files[lock] = 'v1.0.0\ntest-platform ' + binary + ' ' + digest(files[binary]) + '\n';
  const assets = Object.entries(files).map(([name, bytes]) => ({ name, digest: 'sha256:' + digest(bytes) }));
  return { release: { tag_name: 'v1.0.0', assets }, read: name => files[name] };
}

test('checks every target, signature file and inventory against the pinned release', () => {
  const { release, read } = sample();
  assert.deepEqual(checkRelease(release, read).targets, ['test-platform']);
  for (const asset of release.assets) {
    const missing = release.assets.filter(entry => entry !== asset);
    assert.throws(() => checkRelease({ ...release, assets: missing }, read), /asset/);
    assert.throws(() => checkRelease({ ...release, assets: [...missing, { ...asset, digest: '' }] }, read), /asset/);
  }
  assert.throws(() => checkRelease({ ...release, prerelease: true }, read), /stable/);
  assert.throws(() => checkRelease({ ...release, tag_name: 'v2.0.0' }, read), /stable/);
});
