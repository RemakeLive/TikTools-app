import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planProviderVerification, verifyProviderGraph } from '../../../scripts/ci/verify-tls-providers.mjs';

const aws = `tiktools-tls v4.7.0 (/app)|aws-lc-rs
rustls v0.23.49|std,tls12,aws-lc-rs,aws_lc_rs
rustls v0.23.49|std,tls12,aws-lc-rs,aws_lc_rs (*)
aws-lc-rs v1.19.0|
ring v0.17.14|`;
const ring = `tiktools-tls v4.7.0 (/app)|ring
rustls v0.23.49|std,tls12,ring
ring v0.17.14|`;

test('checks isolated providers and ignores unrelated ring uses and duplicate tree rows', () => {
  assert.doesNotThrow(() => verifyProviderGraph(aws, 'aws-lc-rs'));
  assert.doesNotThrow(() => verifyProviderGraph(ring, 'ring'));
});

test('rejects missing, mixed and multiple versions of the rustls provider', () => {
  assert.throws(() => verifyProviderGraph(aws, 'ring'), /only ring/);
  assert.throws(() => verifyProviderGraph(ring.replace(',ring', ',ring,aws_lc_rs'), 'ring'), /only ring/);
  assert.throws(() => verifyProviderGraph(ring.replace('tls12,ring', 'tls12'), 'ring'), /only ring/);
  assert.throws(() => verifyProviderGraph(`${ring}\nrustls v0.22.1|ring`, 'ring'), /only ring/);
});

test('rejects transitive AWS-LC packages in the ring-only binary graph', () => {
  assert.throws(() => verifyProviderGraph(`${ring}\naws-lc-sys v0.41.0|`, 'ring'), /includes an AWS-LC package/);
});


test('a bounded ring desktop check selects only one app configuration', () => {
  assert.deepEqual(planProviderVerification(['--check-app', 'desktop', 'ring']), {
    applications: ['tiktools-desktop'],
    modes: [{ packageFeatures: ['--no-default-features', '--features', 'tls-ring'], provider: 'ring' }],
    appCheck: true,
    https: false,
  });
});

test('a bounded default CLI check retains production features', () => {
  assert.deepEqual(planProviderVerification(['--check-app', 'cli', 'default']), {
    applications: ['tiktools-cli'],
    modes: [{ packageFeatures: [], provider: 'aws-lc-rs' }],
    appCheck: true,
    https: false,
  });
});

test('existing modes retain their coverage and invalid selections fail closed', () => {
  assert.equal(planProviderVerification([]).https, true);
  assert.equal(planProviderVerification([]).appCheck, false);
  assert.equal(planProviderVerification(['--graphs-only']).https, false);
  assert.equal(planProviderVerification(['--check-apps']).appCheck, true);
  for (const args of [
    ['--check-app'], ['--check-app', 'toolchain', 'ring'], ['--check-app', 'cli', 'both'],
    ['--check-app', 'cli', 'ring', 'extra'], ['--check-app', 'constructor', 'default'],
  ]) {
    assert.throws(() => planProviderVerification(args), /Usage:/u);
  }
});
