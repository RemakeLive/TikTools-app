#!/usr/bin/env bash
# Only for jobs reading locked manifests. Native checks install their exact toolchains.
set -euo pipefail

if rustup run "$RUSTUP_TOOLCHAIN" cargo --version 2>/dev/null; then
  exit 0
fi

if version=$(rustup run stable cargo --version 2>/dev/null) &&
   [[ "$version" =~ ^cargo[[:space:]]([0-9]+\.[0-9]+\.[0-9]+)[[:space:]] ]] &&
   printf '%s\n' "$MSRV_TOOLCHAIN" "${BASH_REMATCH[1]}" | sort -VC; then
  echo "Using preinstalled $version for metadata"
  echo 'RUSTUP_TOOLCHAIN=stable' >> "$GITHUB_ENV"
else
  rustup toolchain install "$RUSTUP_TOOLCHAIN" --profile minimal
fi
