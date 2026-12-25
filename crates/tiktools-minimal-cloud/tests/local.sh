#!/usr/bin/env bash
set -euo pipefail
backend=$(cd "${1:?pass the RemakeBackend checkout}/minimal" && pwd)
cd "$(dirname "$0")/.."
pin=ae14baf02b10c127304307bb24dfce7d170e8ce3
if [[ $(git -C "$backend" rev-parse HEAD) != "$pin" || -n $(git -C "$backend" status --porcelain -- .) ]]; then
    echo "Expected clean minimal/ at $pin" >&2
    exit 1
fi
(
    cd "$backend"
    cargo build --locked --target-dir target
    python3 tests/contract.py
    cargo build --locked --no-default-features --features hosted --target-dir target/hosted
)
cmp schemas.json "$backend/schemas.json"
export MINIMAL_CLOUD_BIN="$backend/target/debug/minimal-cloud"
export HOSTED_CLOUD_BIN="$backend/target/hosted/debug/minimal-cloud"
target=$(cargo metadata --locked --no-deps --format-version 1 | python3 -c 'import sys,json; print(json.load(sys.stdin)["target_directory"])')
cargo build --locked --example preferences --example minimal-cloud-cli
export PREFERENCES_BIN="$target/debug/examples/preferences"
export CLOUD_CLI_BIN="$target/debug/examples/minimal-cloud-cli"
cargo test --locked -- --include-ignored
