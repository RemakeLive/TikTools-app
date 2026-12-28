#!/usr/bin/env bash
# Run from remakelive-studio on Linux. Never edit the original Cargo checkout.
set -euo pipefail
repo=${1:?Pass a local host-runtime Git checkout containing the pinned revision}
rev=$(sed -n 's/^remakelive-host = .*rev = "\([a-f0-9]*\)".*/\1/p' Cargo.toml)
[[ $rev =~ ^[0-9a-f]{40}$ ]]
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
git -C "$repo" archive "$rev" | tar -xf - -C "$work"
cp tests/rust/host-runtime/conformance.rs "$work/examples/"
cd "$work"
export CARGO_BUILD_JOBS=${CARGO_BUILD_JOBS:-2} CARGO_PROFILE_DEV_DEBUG=0 CARGO_INCREMENTAL=0
export RUSTC_WRAPPER="" RUSTC_WORKSPACE_WRAPPER=""
for mode in headless webview; do
    export CARGO_TARGET_DIR="$work/target-$mode"
    features=stdio,ipc,websocket
    if [[ $mode == webview ]]; then features+=,webview; fi
    args=(--locked --features "$features")
    echo "$mode at $rev"
    cargo tree "${args[@]}" -e normal --prefix none --format '{p}' | sed 's/ (\*)$//' | sort -u >"$work/$mode.txt"
    wc -l "$work/$mode.txt"
    if [[ $mode == headless ]] && grep -E '^(gtk|wry|tiktools-core|webkit2gtk|remakelive-webview) ' "$work/$mode.txt"; then
        echo "Unexpected desktop dependency" >&2
        exit 1
    fi
    time cargo build "${args[@]}" --example conformance
    timeout 45s "$CARGO_TARGET_DIR/debug/examples/conformance"
done
