#!/usr/bin/env bash
# Manual Jammy comparison. No release signing or production output directories.
set -euo pipefail
[[ "$(getconf GNU_LIBC_VERSION)" == 'glibc 2.35' && "$RUSTUP_TOOLCHAIN" == 1.100.1 ]]
rustc -vV | tee /dev/stderr | node --input-type=module -e '
  import { readFileSync } from "node:fs";
  import { validateForgeRustc } from "./scripts/lib/forge-compiler.mjs";
  validateForgeRustc(readFileSync(0, "utf8"));
'

compiler=${1:?expected stock or forge}
work=$(mktemp -d "$RUNNER_TEMP/jammy.XXXXXXXX")
unset RUSTC_WRAPPER RUSTC_WORKSPACE_WRAPPER
case "$compiler" in
  stock)
    command=(node scripts/build/cargo-with-linker.mjs build)
    ;;
  forge)
    # The v0.2.3 prebuilt CLI requires newer glibc. Build just its driver
    # from the exact upstream revision, retaining the official stable backend.
    started=$SECONDS
    revision=1a743bd24ca2e8a974fd0e7007f985ef19d27873
    nightly=nightly-2026-11-13
    rustup toolchain install "$nightly" --profile minimal
    git init -q "$work/source"
    (
      cd "$work/source"
      git fetch -q --depth 1 https://github.com/0xtlt/forge.git "$revision"
      git checkout -q --detach FETCH_HEAD
      [[ "$(git rev-parse HEAD)" == "$revision" ]]
      FORGE_BUILD_SHA="$revision" FORGE_BUILD_CHANNEL=source \
        cargo +"$nightly" build --release --locked -p forge-tool
    )
    forge="$work/source/target/release/forge"
    "$forge" --forge-version | tee /dev/stderr | grep -F "forge v0.2.3 (${revision:0:12},"
    archive="$work/forge.tar.gz"
    curl -q -fsSL --proto '=https' --proto-redir '=https' --max-time 120 --retry 2 \
      https://github.com/0xtlt/forge/releases/download/v0.2.3/forge-v0.2.3-x86_64-unknown-linux-gnu.tar.gz -o "$archive"
    echo "6939a0acb84feeb51ce298de09a2f07b8b926da27bd9021d62ca0ac027f6b432  $archive" | sha256sum --check
    tar -xzf "$archive" -C "$work" ./backend/librustc_codegen_forge.so
    export FORGE_BACKEND="$work/backend/librustc_codegen_forge.so"
    echo "845ee72357717ac4d254c084e05ba32beffe93e4185012b01697194d9188ae1c  $FORGE_BACKEND" | sha256sum --check
    sha256sum "$forge"
    echo "Forge driver and backend setup took $((SECONDS-started)) s" >> "$GITHUB_STEP_SUMMARY"
    export FORGE_HOME="$work/home" FORGE_NO_LLVM_FALLBACK=1 FORGE_NATIVE_CACHE=0
    export FORGE_JOBS="$CARGO_BUILD_JOBS" FORGE_THREADS=1 FORGE_CODEGEN_THREADS=1
    command=("$forge" +1.100.1 build --no-llvm-fallback --no-store --unwind)
    ;;
  *) echo 'Expected stock or forge' >&2; exit 1 ;;
esac

# Never let Cargo accept fingerprints from the other compiler.
export CARGO_TARGET_DIR="$work/target" CARGO_BUILD_BUILD_DIR="$work/build"
started=$SECONDS
"${command[@]}" --release --locked -p tiktools-desktop
duration=$((SECONDS-started))
export RELEASE_BINARY="$CARGO_TARGET_DIR/release/tiktools-desktop"
bun scripts/release/check-version.ts --binary
echo "RELEASE_BINARY=$RELEASE_BINARY" >> "$GITHUB_ENV"
{
  echo "Jammy $compiler release build at $GITHUB_SHA took $duration s"
  sha256sum "$RELEASE_BINARY"
} | tee -a "$GITHUB_STEP_SUMMARY"
