import assert from 'node:assert/strict';
import test from 'node:test';
import { compareCargoUnits } from './compare-cargo-units.mjs';

const edge = (index, alias = 'dep') => ({ index, extern_crate_name: alias, public: false });
const unit = (name, overrides = {}) => ({
  pkg_id: `path+file:///fixture/${name}#1.0.0`,
  target: { name, kind: ['lib'], src_path: `/fixture/${name}/src/lib.rs` },
  profile: { name: 'test', opt_level: '0', debuginfo: 1 },
  mode: 'build',
  platform: null,
  features: [],
  dependencies: [],
  ...overrides,
});
const graph = (units, roots = [units.length - 1]) => ({ version: 1, roots, units });

test('ignores unit and edge ordering while retaining dependency identity', () => {
  const before = graph([
    unit('dep', { features: ['b', 'a'] }),
    unit('ext'),
    unit('bin', { dependencies: [edge(0), edge(1, 'ext')] }),
  ]);
  const after = graph([
    unit('bin', { dependencies: [edge(1, 'ext'), edge(2)] }),
    unit('ext'),
    unit('dep', { features: ['a', 'b'] }),
  ], [0]);
  const result = compareCargoUnits(after, [before]);
  assert.equal(result.sameUnitGraph, 3);
  assert.equal(result.roots.matched[0].target, 'bin');
});

test('profile labels alone do not make compiler units different', () => {
  const before = graph([unit('dep')]);
  const after = graph([unit('dep', { profile: { name: 'dev', opt_level: '0', debuginfo: 1 } })]);
  assert.equal(compareCargoUnits(after, [before]).sameUnitGraph, 1);
});

test('keeps profile, resolved feature, platform, and emitting mode differences distinct from hits', () => {
  const before = graph([unit('library')]);
  const after = graph([
    unit('library', { mode: 'check' }),
    unit('library', { profile: { name: 'test', opt_level: '3', debuginfo: 1 } }),
    unit('library', { platform: 'aarch64-unknown-linux-gnu' }),
    unit('library', { features: ['local-web'] }),
  ]);
  assert.equal(compareCargoUnits(after, [before]).differentModeProfilePlatformOrFeatures, 4);
});

test('identifies changes inherited from a transitive dependency even for identical package names', () => {
  const before = graph([
    unit('leaf'), unit('middle', { dependencies: [edge(0)] }), unit('root', { dependencies: [edge(1)] }),
  ]);
  const after = graph([
    unit('leaf', { mode: 'check' }), unit('middle', { dependencies: [edge(0)] }), unit('root', { dependencies: [edge(1)] }),
  ]);
  const result = compareCargoUnits(after, [before]);
  assert.equal(result.sameUnitGraph, 0);
  assert.equal(result.dependencyGraphDiffers, 2);
  assert.equal(result.roots.unmatched[0].reason, 'dependencyGraphDiffers');
});

test('merges graph availability without confusing a test executable with the CLI binary', () => {
  const before = graph([
    unit('tiktools', { mode: 'test', target: { name: 'tiktools', kind: ['bin'] } }),
  ]);
  const binary = unit('tiktools', { target: { name: 'tiktools', kind: ['bin'] } });
  const other = graph([binary]);
  assert.equal(compareCargoUnits(other, [before]).sameUnitGraph, 0);
  assert.equal(compareCargoUnits(other, [before, other]).sameUnitGraph, 1);
});

test('rejects unsupported formats, invalid references and dependency cycles', () => {
  assert.throws(() => compareCargoUnits({ version: 2 }, []), /supported Cargo unit graph/);
  assert.throws(() => compareCargoUnits(graph([unit('x')], [9]), []), /invalid root/);
  assert.throws(() => compareCargoUnits(graph([unit('x', { dependencies: [edge(5)] })]), []), /invalid unit or dependency/);
  assert.throws(() => compareCargoUnits(graph([unit('x', { dependencies: [edge(0)] })]), []), /dependency cycle/);
});
