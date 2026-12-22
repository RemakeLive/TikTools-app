# TikTools Rust library distribution

The GitHub application release includes the Cargo packages, SDK/contract
archive and public Rust documentation for that application version. Download
the assets and SHA256SUMS.txt from the matching
[application release](https://github.com/RemakeLive/TikTools-app/releases),
then verify their hashes:

```sh
sha256sum --check SHA256SUMS.txt
```

## Library inventory

| Workspace crate | Distribution |
| --- | --- |
| `tiktools-aggregation` | Cargo package artifact, Git pin |
| `tiktools-competitions` | Cargo package artifact, Git pin |
| `tiktools-contracts` | Git pin and generated SDK contracts |
| `tiktools-control-api` | Git pin and Control API schema |
| `tiktools-client` | Git pin and Rust API documentation |
| `tiktools-app-update`, `tiktools-tls`, `tiktools-provider-registry`, `tiktools-collaboration` | Internal host policy and implementation |
| `tiktools-cli`, `tiktools-desktop`, `tiktools-core` | Application implementation |
| `tiktools-provider-host`, `tiktools-provider-mock` | Internal runtime and testing |
| `tiktools-cloud-auth`, `tiktools-cloud-sync` | Internal Cloud implementation |

Aggregation and competitions have registry-only dependencies. Each release
runs Cargo's package verification, including compilation of the standalone
package. Their `.crate` archives can be unpacked and used as path dependencies.
Workspace integration tests remain in the application source tree.

The two registry names are candidates for first publication. The release
workflow includes an opt-in registry job for stable releases. Maintainers
must provision `CARGO_REGISTRY_TOKEN` and set the variable
`PUBLISH_RUST_CRATES=true` in the authorized Actions repository (including the
release fork) when ready to publish. Publication requires the canonical public
release at the exact tagged source commit. Each candidate has no local crate
dependencies, so both can be published independently. The job uses the inventory
order (aggregation, competitions), verifies the standalone archives against
the packaged release artifacts, and completes both dry-runs before attempting
any upload.
The job downloads the registry packages and checksums from the immutable public
release, so a retry can use the release even after temporary workflow artifacts
expire. It accepts an already published version only when its checksum matches
the verified archive. A feed or documentation dispatch failure after the
release becomes public does not prevent registry verification. Ownership and
the first actual upload still require registry access. Registry publication
is reported separately in the Actions job status; a skipped optional job
means the crates are available only as GitHub assets. The remaining public Rust
libraries depend on other workspace crates or Git pins without matching
published registry versions.
In particular, contracts requires the external plugin API, and control API
and client require the host/runtime and application core.

Plugin package, registry, installer and toolchain contracts, provider SDK,
Cloud client and Cloud contracts are owned by their separate upstream
repositories. Their revision pins in the application source are authoritative
for compatibility.

### Resume registry publication

If a stable release is already public and its registry job could not finish,
rerun just the registry job. For an older release whose workflow run can no
longer be retried, use a clean checkout of the exact canonical release tag
and provision the registry token in the local environment before running:

```sh
export RELEASE_TAG=v4.7.0
test -n "$CARGO_REGISTRY_TOKEN"
repo=RemakeLive/TikTools-app
version="${RELEASE_TAG#v}"
test "$(gh api "repos/$repo/commits/$RELEASE_TAG" -q .sha)" = "$(git rev-parse HEAD)"
gh release view "$RELEASE_TAG" -R "$repo" --json isDraft,isPrerelease \
  | jq -e '.isDraft == false and .isPrerelease == false'
gh release download "$RELEASE_TAG" -R "$repo" --dir backend-release \
  --pattern SHA256SUMS.txt --pattern "tiktools-aggregation-$version.crate" \
  --pattern "tiktools-competitions-$version.crate"
bun scripts/release/publish-backend-crates.ts backend-release
```

The publisher verifies the exact archive checksums and does not replace any
published version. This recovery does not create or edit the GitHub release.

## Version matrix

The initial 4.7.0 distribution has the following version mapping. For subsequent releases, use the version and pinned packages in their own release provenance.

| Application train | Local Rust libraries | Plugin SDK (TypeScript) | Plugin UI (TypeScript) |
| --- | --- | --- | --- |
| 4.7.0 | 4.7.0 | 4.0.6 | 4.4.8 |

The first two columns share `workspace.package.version` (the version bump
script updates all inheriting local crates). The external packages keep the
versions and hashes recorded in
[`vendor/tiktools-plugin-sdk/provenance.json`](https://github.com/RemakeLive/TikTools-app/blob/remake/vendor/tiktools-plugin-sdk/provenance.json).

The application releases ship the following assets in addition to installers.

- `tiktools-aggregation-<version>.crate` and
  `tiktools-competitions-<version>.crate` contain Cargo's verified packages.
- `tiktools-sdk-<version>.tar.gz` contains the generated automation
  TypeScript/JSON Schema and its canonical JSON types under their original
  repository-relative paths, the exact Control API and CLI schema snapshots with
  provenance, pinned plugin SDK/UI tarballs and their provenance, and
  a release manifest with source commit and file checksums.
- `tiktools-rust-docs-<version>.tar.gz` contains Rust documentation for the five
  public crates, generated with their normal feature configuration. Extract
  the archive and open the crate's `index.html` in the corresponding directory.

Historical releases may only include platform packages. Use the application
tag to locate their source and contracts.

## Consume the libraries

Use the exact source commit from release provenance for dependencies on a Git
revision. Replace the example revision with that commit in your Cargo manifest.

```toml
[dependencies]
tiktools-contracts = { git = "https://github.com/RemakeLive/TikTools-app", rev = "<application-commit>" }
tiktools-control-api = { git = "https://github.com/RemakeLive/TikTools-app", rev = "<application-commit>" }
tokio = { version = "1", features = ["macros", "rt-multi-thread"] }
serde_json = "1"
```

Generate a JSON Schema for the automation event contract locally:

```rust
fn main() {
    let schema = tiktools_contracts::automation_contract_schema();
    println!("{}", schema);
}
```

Discover methods from a running local host with the application's IPC client:

```rust
#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    let client = tiktools_control_api::ControlClient::connect().await?;
    let discovery = client.call_value("rpc.discover", serde_json::json!({})).await?;
    println!("{}", discovery);
    Ok(())
}
```

Use the typed client and ordinary host capability discovery. Endpoint
availability depends on the running host, its features and permissions.

## API stability

The public Rust libraries and generated contracts target a specific application
train. Rust API and wire changes can occur at application releases. Pin the
exact revision, match the host version, and review the release notes and schema
diff when upgrading. Internal host implementation details carry no external API
stability guarantee. The independently versioned plugin SDK keeps its own
compatibility policy.

Maintainers can build these distributions without publishing by checking out
the exact release tag and running:

```sh
RELEASE_TAG=v4.7.0 bun scripts/release/package-backend-release.ts backend-release
```

The release pipeline verifies and attaches these artifacts to the immutable
application release with the platform assets. The update feed continues to
refer to signed installer packages.
