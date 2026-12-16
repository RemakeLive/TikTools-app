# Standalone developer tools

For Linux x86-64 (glibc 2.35+) or Windows x86-64, run `bun scripts/install-tools.ts` to download the five host tools under `target/tools`. The application checks the SHA-256 in `scripts/tools.lock.json` before using any download or cache entry.

Set `TIKTOOLS_PREBUILT_TOOLS=1` for development plugin staging, plugin packaging, native addon staging, UtilityCSS generation or desktop package assembly. The selected tools are fetched on demand. Desktop assembly honors an explicit `RELEASE_TOOLCHAIN_BINARY` first. Use the native host matching the desktop target. A bad digest stops the operation. Delete the affected cache entry and retry only after checking the release.

Unset the variable for the source build, including when changing the compiler, plugin format or templates. Plugin-specific Rust backends still need their own builds.

## Publishing

Push a reviewed `tools-vX.Y.Z` tag to build the tools independently of desktop releases. Verify the release commit and both job logs. Compare each binary against the published SHA256SUMS and commit the reviewed tag and ten hashes together. Run the standalone tool tests and check that the downloaded UtilityCSS compiler reproduces the current CSS. Validate the devkit against a catalog plugin before adopting a new release.

Catalog maintainers can download only the matching `tiktools-plugin` asset, verify its hash, make it executable on Linux and run `tiktools-plugin build path/to/plugin --out-dir dist`. The application checkout is unnecessary for declarative plugins. A local build does not confer publisher trust.

Run `TIKTOOLS_PLUGINS_REPO=/path/to/plugins-example-tiktools TIKTOOLS_PREBUILT_TOOLS=1 bun scripts/test-plugin-frame.ts` to compile the SonicBoom Vue component tree, stage host resources in a temporary directory and test the resulting plugin in Chromium.
