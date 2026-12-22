import { expect, test } from 'bun:test';
import { contractManifestInput, contractSources, digest } from '../../../scripts/lib/control-contract.ts';

const fingerprint = (source: string) => digest(contractManifestInput(source));
const source = `[package]
name = "example"
version.workspace = true
homepage.workspace = true
description = "Old text"

[dependencies]
example = { version = "1", features = ["serde"] }

[features]
default = ["http"]
http = []
`;

test('package links, descriptions, comments and key ordering do not invalidate references', () => {
  const edited = source
    .replace('homepage.workspace = true\ndescription = "Old text"', 'repository = "https://example.com/repo"\nhomepage = "https://example.com"\ndescription = "New text"\npublish = false')
    .replace('[features]\ndefault = ["http"]\nhttp = []', '[features]\n# A comment\nhttp = []\ndefault = ["http"]')
    .replaceAll('\n', '\r\n');
  expect(fingerprint(edited)).toBe(fingerprint(source));
});

test('feature, dependency, package identity and build changes still invalidate references', () => {
  for (const variant of [
    source.replace('default = ["http"]', 'default = []'),
    source.replace('version = "1"', 'version = "2"'),
    source.replace('name = "example"', 'name = "other"'),
    source.replace('version.workspace = true', 'version = "1.0.0"'),
    source.replace('description = "Old text"', 'build = "build-alt.rs"'),
    source + '\n[target.\'cfg(windows)\'.dependencies]\nwin-test = "1"\n',
    source + '\n[package.metadata.contract]\ndescription = "Custom metadata is not stripped"\n',
  ]) {
    expect(fingerprint(variant)).not.toBe(fingerprint(source));
  }
});

test('reference inputs retain crate code and manifests while excluding standalone tests', async () => {
  const sources = await contractSources();
  expect(sources['crates/tiktools-control-api/src/lib.rs']).toBeTruthy();
  expect(sources['crates/tiktools-control-api/Cargo.toml']).toBeTruthy();
  expect(sources['crates/tiktools-control-api/tests/remote_points_commands.rs']).toBeUndefined();
  expect(sources['crates/tiktools-core/src/control/widgets/tests.rs']).toBeTruthy();
});
