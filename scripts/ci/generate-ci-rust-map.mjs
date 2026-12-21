import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { relative, dirname } from 'node:path';

const metadata = JSON.parse(execFileSync('cargo', ['metadata', '--format-version', '1', '--no-deps', '--locked'], {
  encoding: 'utf8',
}));
const members = metadata.packages.filter(pkg => metadata.workspace_members.includes(pkg.id));
const byPath = new Map(members.map(pkg => [dirname(pkg.manifest_path), pkg.name]));
const reverse = new Map(members.map(pkg => [pkg.name, new Set()]));
for (const pkg of members) {
  for (const dep of pkg.dependencies) {
    const name = byPath.get(dep.path);
    if (name) reverse.get(name).add(pkg.name);
  }
}

function affected(name) {
  const seen = new Set([name]);
  for (const current of seen) {
    for (const dependent of reverse.get(current)) seen.add(dependent);
  }
  return [...seen].sort();
}

const map = Object.fromEntries(members
  .map(pkg => [relative(metadata.workspace_root, dirname(pkg.manifest_path)).replaceAll('\\', '/'), affected(pkg.name)])
  .sort(([a], [b]) => a.localeCompare(b, 'en')));
const output = JSON.stringify(map, null, 2) + '\n';
const path = new URL('./ci-rust-map.json', import.meta.url);
if (process.argv.includes('--check')) {
  if (readFileSync(path, 'utf8') !== output) {
    console.error('Rust CI map is stale. Run node scripts/ci/generate-ci-rust-map.mjs.');
    process.exitCode = 1;
  }
} else {
  writeFileSync(path, output);
}
