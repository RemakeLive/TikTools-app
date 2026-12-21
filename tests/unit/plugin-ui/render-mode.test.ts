import { expect, test } from 'vitest';
import { resolvePluginRenderMode, type PluginRenderIdentity } from '../../../src/plugin-ui/render-mode.ts';

const verifiedPackage: PluginRenderIdentity = {
  publisherId: 'example-publisher',
  pluginId: 'example.panel',
  version: '1.2.3',
  artifactId: 'immutable-artifact-1',
};
const requested = 'integrated' as const;
const eligible = {
  requested,
  iframeAvailable: true,
  integratedAvailable: true,
  verifiedPackage,
  approval: { ...verifiedPackage },
};

test('keeps iframe as default even with an approved mount', () => {
  expect(resolvePluginRenderMode({ ...eligible, requested: undefined })).toEqual({
    requested: 'iframe', active: 'iframe', reason: 'requested-iframe',
  });
  expect(resolvePluginRenderMode({ ...eligible, requested: 'iframe', iframeAvailable: false })).toEqual({
    requested: 'iframe', active: 'unavailable', reason: 'iframe-unavailable',
  });
});

test('requires host verification, not just an approval or an integrated entry', () => {
  expect(resolvePluginRenderMode({ ...eligible, verifiedPackage: undefined })).toEqual({
    requested, active: 'iframe', reason: 'verification-required',
  });
  const emptyArtifact = { ...verifiedPackage, artifactId: ' ' };
  expect(resolvePluginRenderMode({ ...eligible, verifiedPackage: emptyArtifact, approval: emptyArtifact })).toEqual({
    requested, active: 'iframe', reason: 'verification-required',
  });
});

test('requires affirmative approval tied to the exact verified identity', () => {
  expect(resolvePluginRenderMode({ ...eligible, approval: undefined })).toEqual({
    requested, active: 'iframe', reason: 'approval-required',
  });
  for (const field of ['publisherId', 'pluginId', 'version', 'artifactId'] as const) {
    const changedPackage = { ...verifiedPackage, [field]: 'different' };
    expect(resolvePluginRenderMode({ ...eligible, verifiedPackage: changedPackage })).toEqual({
      requested, active: 'iframe', reason: 'approval-required',
    });
  }
});

test('never substitutes integrated for a missing iframe', () => {
  expect(resolvePluginRenderMode({ ...eligible, approval: undefined, iframeAvailable: false })).toEqual({
    requested, active: 'unavailable', reason: 'approval-required',
  });
});

test('approved identity still needs an available integrated mount', () => {
  expect(resolvePluginRenderMode({ ...eligible, integratedAvailable: undefined })).toEqual({
    requested, active: 'iframe', reason: 'integrated-unavailable',
  });
  expect(resolvePluginRenderMode({ ...eligible, integratedAvailable: false, iframeAvailable: false })).toEqual({
    requested, active: 'unavailable', reason: 'integrated-unavailable',
  });
});

test('selects integrated only for an explicit request with matching approval and mount', () => {
  expect(resolvePluginRenderMode({ ...eligible, iframeAvailable: false })).toEqual({
    requested, active: 'integrated', reason: 'approved',
  });
});
