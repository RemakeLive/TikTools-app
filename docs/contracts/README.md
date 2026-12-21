# Versioned Control API schemas

Download the discovery snapshot for the exact TikTools application tag you target. This is a JSON catalog of methods and their parameter and result schemas, not a client library or a desktop update. Verify actual capabilities against the running host with `tiktools api discover`.

```sh
gh release download control-api-v4.7.0 --repo RemakeLive/TikTools-app \
  --pattern control-api.json --pattern provenance.json --pattern SHA256SUMS.txt
sha256sum --check SHA256SUMS.txt
```

Replace `v4.7.0` with the matching application version. If there is no schema release for a particular tag, consult `docs/contracts/` at that tag if available. The provenance records the generator and source fingerprints for the checked-in snapshot.

Maintainers: run **Control API schema release** from the default branch and enter the existing application tag. The workflow reads that tag, validates the schema against its provenance, and publishes a separate non-latest GitHub release. It never edits the application's desktop release or runs the app build.

If publication stops after creating a draft, inspect the release in GitHub. If it is still an incomplete draft, have a maintainer remove only that draft, then rerun the workflow to upload and verify from the original application tag. Do not delete the application tag or change an existing published release.
