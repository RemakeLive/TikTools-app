# Standalone developer tools

For Linux x86-64 (glibc 2.35+) or Windows x86-64, run `bun scripts/install-tools.ts` to download the five host tools under `target/tools`. The application checks the SHA-256 in `scripts/tools.lock.json` before using any download or cache entry.

Linux and Windows x64 use the pinned tools by default for development plugin staging, plugin packaging, native addon staging, UtilityCSS generation or desktop package assembly. The selected tools are fetched on demand. Desktop assembly honors an explicit `RELEASE_TOOLCHAIN_BINARY` first. Use the native host matching the desktop target. A bad digest stops the operation. Delete the affected cache entry and retry only after checking the release.

For a source build set `TIKTOOLS_PREBUILT_TOOLS=0` and clone [tiktools-toolchain](https://github.com/RemakeLive/tiktools-toolchain) alongside the app or point `TIKTOOLS_TOOLCHAIN_REPO` at your checkout. Other platforms use this path by default. Plugin-specific Rust backends still need their own builds.

Widget document tests exercise the production compiler process. Run `bun scripts/install-tools.ts` before offline testing or supply an absolute `TIKTOOLS_TOOLCHAIN_BIN` for local development. The desktop installer bundles the executable and requires no developer tools on the end user's machine.

The app retains the host integration and the protocol contract. Run native loader and package tests in [tiktools-plugin-runtime](https://github.com/RemakeLive/tiktools-plugin-runtime). Update all runtime pins together in Cargo.toml.

## Publishing

In the toolchain repository, push a reviewed `tools-vX.Y.Z` tag to build the tools independently of desktop releases. Verify the release commit and both job logs. Compare each binary against the published SHA256SUMS and commit the reviewed tag and ten hashes together. Run the standalone tool tests and check that the downloaded UtilityCSS compiler reproduces the current CSS. Validate the devkit against a catalog plugin before adopting a new release.

Catalog maintainers can download only the matching `tiktools-plugin` asset, verify its hash, make it executable on Linux and run `tiktools-plugin build path/to/plugin --out-dir dist`. The application checkout is unnecessary for declarative plugins. A local build does not confer publisher trust.

Run `TIKTOOLS_PLUGINS_REPO=/path/to/plugins-example-tiktools TIKTOOLS_PREBUILT_TOOLS=1 bun scripts/test-plugin-frame.ts` to compile the SonicBoom Vue component tree, stage host resources in a temporary directory and test the resulting plugin in Chromium.
