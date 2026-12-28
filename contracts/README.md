# Versioned Control API schemas

Download the discovery snapshot for the exact RemakeLive Studio application tag you target. This is a JSON catalog of methods and their parameter and result schemas, not a client library or a desktop update. Verify actual capabilities against the running host with `tiktools api discover`.

```sh
gh release download control-api-v4.7.0 --repo RemakeLive/remakelive-studio \
  --pattern control-api.json --pattern provenance.json --pattern SHA256SUMS.txt
sha256sum --check SHA256SUMS.txt
```

Replace `v4.7.0` with the matching application version. If there is no schema release for a particular tag, consult `docs/contracts/` at that tag if available. The provenance records the generator and source fingerprints for the checked-in snapshot.

Maintainers: run **Control API schema release** from the default branch and enter the existing application tag. The workflow reads that tag, validates the schema against its provenance, and publishes a separate non-latest GitHub release. It never edits the application's desktop release or runs the app build.

If publication stops after creating a draft, inspect the release in GitHub. If it is still an incomplete draft, have a maintainer remove only that draft, then rerun the workflow to upload and verify from the original application tag. Do not delete the application tag or change an existing published release.

See the [Rust library distribution guide](rust-library-distribution.md) for SDK bundles and Rust crates attached to application releases.

## Updating references in a pull request

Changes to descriptive Cargo metadata (such as repository and homepage links)
do not require a new snapshot. For a real Rust or feature change, download the
`rpc-cli-reference-patch` artifact from the PR's CI run when it is available.
On the same revision in your PR branch, apply and commit it:

```sh
git apply --check rpc-cli-reference.patch
git apply rpc-cli-reference.patch
git add docs/contracts/{control-api,cli-help,provenance}.json
git commit -m "Refresh the RPC and CLI references"
```

CI never writes to contributor branches. The patch comes from the tested merge
tree; if applying it fails after the base or PR changes, update your branch and
use the new run's patch. To regenerate locally instead, run
`bun docs/scripts/regenerate-control.ts`.
