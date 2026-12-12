// Compares saved Cargo plans. It neither invokes Cargo nor predicts elapsed time.
import { createHash } from 'node:crypto';
import { closeSync, constants, fstatSync, openSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const MAX_BYTES = 16 * 1024 * 1024;
const MAX_UNITS = 10_000;
const MAX_SUPPLIERS = 8;

function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.keys(value).sort().map((key) => [key, canonical(value[key])]));
}

function localKey(unit) {
  const { dependencies, features, profile, ...identity } = unit;
  const { name, ...settings } = profile;
  // Cargo's Profile hash excludes the display name. Keep every serialized
  // setting even when the names are 'test' and 'dev'; the runner must also
  // use the same build output path before artifacts can be reused.
  return JSON.stringify(canonical({ ...identity, profile: settings, features: [...features].sort() }));
}

function withSignatures(graph) {
  if (graph?.version !== 1 || !Array.isArray(graph.units) || graph.units.length > MAX_UNITS
    || !Array.isArray(graph.roots)) throw new Error('Expected a supported Cargo unit graph (version 1).');
  const { units, roots } = graph;
  const validIndex = (i) => Number.isInteger(i) && i >= 0 && i < units.length;
  if (!roots.every(validIndex)) throw new Error('Cargo graph has an invalid root.');
  if (!units.every((unit) => unit && typeof unit.pkg_id === 'string'
    && typeof unit.mode === 'string' && unit.target && typeof unit.target.name === 'string'
    && unit.profile && typeof unit.profile === 'object'
    && Array.isArray(unit.features) && unit.features.every((feature) => typeof feature === 'string')
    && Array.isArray(unit.dependencies) && unit.dependencies.every((edge) => edge && validIndex(edge.index)))) {
    throw new Error('Cargo graph has an invalid unit or dependency.');
  }

  // Work bottom-up instead of recursing on potentially deep workspace graphs.
  const localKeys = units.map(localKey);
  const dependents = units.map(() => []);
  units.forEach((unit, i) => {
    for (const edge of unit.dependencies) dependents[edge.index].push(i);
  });
  const pending = units.map((unit) => unit.dependencies.length);
  const ready = units.flatMap((_, index) => pending[index] === 0 ? [index] : []);
  const signatures = units.map(() => '');
  for (let cursor = 0; cursor < ready.length; cursor++) {
    const i = ready[cursor];
    // Include alias and every other emitted edge attribute as well as the
    // structural signature of the referred-to unit, not its graph index.
    const edges = units[i].dependencies.map(({ index, ...edge }) => (
      JSON.stringify(canonical({ ...edge, signature: signatures[index] }))
    )).sort();
    signatures[i] = createHash('sha256').update(JSON.stringify([localKeys[i], edges])).digest('hex');
    for (const parent of dependents[i]) {
      if (--pending[parent] === 0) ready.push(parent);
    }
  }
  if (ready.length !== units.length) throw new Error('Cargo unit graph contains a dependency cycle.');
  return { units, roots, localKeys, signatures };
}

const packageTarget = ({ pkg_id, target }) => JSON.stringify([pkg_id, target.name, target.kind]);
const summary = ({ pkg_id, target, mode, features, profile }) => ({
  package: pkg_id, target: target.name, kind: target.kind, mode, profile: profile.name, features,
});

export function compareCargoUnits(requested, supplied) {
  const requestedGraph = withSignatures(requested);
  const suppliedGraphs = supplied.map(withSignatures);
  const available = new Set(suppliedGraphs.flatMap((graph) => graph.signatures));
  const availableWithoutEdges = new Set(suppliedGraphs.flatMap((graph) => graph.localKeys));
  const packageTargets = new Set(suppliedGraphs.flatMap(({ units }) => units.map(packageTarget)));
  const reasons = {
    sameUnitGraph: 0,
    dependencyGraphDiffers: 0,
    differentModeProfilePlatformOrFeatures: 0,
    packageOrTargetAbsent: 0,
  };
  const countsByMode = new Map();
  const sameRoots = [];
  const differentRoots = [];
  const roots = new Set(requestedGraph.roots);
  for (const [i, unit] of requestedGraph.units.entries()) {
    const same = available.has(requestedGraph.signatures[i]);
    const reason = same ? 'sameUnitGraph'
      : availableWithoutEdges.has(requestedGraph.localKeys[i]) ? 'dependencyGraphDiffers'
        : packageTargets.has(packageTarget(unit)) ? 'differentModeProfilePlatformOrFeatures'
          : 'packageOrTargetAbsent';
    reasons[reason]++;
    const mode = countsByMode.get(unit.mode) ?? { planned: 0, sameUnitGraph: 0 };
    mode.planned++;
    if (same) mode.sameUnitGraph++;
    countsByMode.set(unit.mode, mode);
    if (roots.has(i)) (same ? sameRoots : differentRoots).push({ ...summary(unit), reason });
  }
  return {
    requestedUnits: requestedGraph.units.length,
    supplierUnits: suppliedGraphs.map(({ units }) => units.length),
    ...reasons,
    byMode: Object.fromEntries([...countsByMode].sort()),
    roots: { matched: sameRoots, unmatched: differentRoots },
  };
}

function readGraph(path) {
  const fd = openSync(path, constants.O_RDONLY | constants.O_NONBLOCK);
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile() || stat.size > MAX_BYTES) throw new Error(`Not a regular graph under ${MAX_BYTES} bytes: ${path}`);
    return JSON.parse(readFileSync(fd, 'utf8'));
  } finally {
    closeSync(fd);
  }
}

function cli([requested, ...supplied]) {
  if (!requested || supplied.length < 1 || supplied.length > MAX_SUPPLIERS) {
    throw new Error('Usage: node docs/internal/forge/compare-cargo-units.mjs REQUESTED.json EARLIER.json ...');
  }
  console.log(JSON.stringify(compareCargoUnits(readGraph(requested), supplied.map(readGraph)), null, 2));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { cli(process.argv.slice(2)); }
  catch (error) { console.error(error.message); process.exitCode = 1; }
}
