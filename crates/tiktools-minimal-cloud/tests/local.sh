#!/usr/bin/env bash
set -euo pipefail
backend=$(cd "${1:?pass the RemakeBackend checkout}/minimal" && pwd)
cd "$(dirname "$0")/.."
pin=53169f4df50bd739cdf0df23cff31e330c1cf7f0
if [[ $(git -C "$backend" rev-parse HEAD) != "$pin" || -n $(git -C "$backend" status --porcelain -- .) ]]; then
    echo "Expected clean minimal/ at $pin" >&2
    exit 1
fi
(
    cd "$backend"
    cargo build --locked --target-dir target
    python3 tests/contract.py
)
cmp schemas.json "$backend/schemas.json"
export MINIMAL_CLOUD_BIN="$backend/target/debug/minimal-cloud"
target=$(cargo metadata --locked --no-deps --format-version 1 | python3 -c 'import sys,json; print(json.load(sys.stdin)["target_directory"])')
cargo build --locked --example preferences
export PREFERENCES_BIN="$target/debug/examples/preferences"
cargo test --locked -- --include-ignored
