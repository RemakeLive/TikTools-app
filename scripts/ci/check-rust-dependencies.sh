#!/usr/bin/env bash
# Run the same verified Linux x86-64 binaries locally and on the Rust runner.
set -euo pipefail

# The binaries run directly. With CARGO set, machete treats its first flag
# as a subcommand name and silently skips --with-metadata.
unset CARGO
tools=$(mktemp -d)
trap 'rm -rf -- "$tools"' EXIT

install_tool() {
  local repository=$1 version=$2 digest=$3
  local name=${repository##*/}
  local archive=$name-$version-x86_64-unknown-linux-musl
  curl -q -fsSL --proto '=https' --proto-redir '=https' --retry 2 --max-time 60 \
    "https://github.com/$repository/releases/download/$version/$archive.tar.gz" -o "$tools/$name.tar.gz"
  echo "$digest  $tools/$name.tar.gz" | sha256sum --check
  tar -xzf "$tools/$name.tar.gz" -C "$tools" --strip-components=1 "$archive/$name"
}

install_tool EmbarkStudios/cargo-deny 0.20.2 9f12ed4c49936e09b48bf862b595cde2fe64fcbd9d74dfacac6131ca824c8d5f
install_tool bnjbvr/cargo-machete v0.10.1 785d381985140ffa172246d82089adeb7f2eb9c774d961c48f77a4494023afb5

"$tools/cargo-deny" --locked check --hide-inclusion-graph

# Limit the scan to the workspace, including test crates outside crates/.
cargo metadata --locked --no-deps --format-version 1 | jq -er '.packages[].manifest_path' > "$tools/manifests"
mapfile -t manifests < "$tools/manifests"
echo "Checking ${#manifests[@]} workspace members for unused dependencies"
# 0.10.1 can report a per-manifest analysis error on stderr and still exit 0.
status=0
CARGO_NET_OFFLINE=true "$tools/cargo-machete" --with-metadata --quiet "${manifests[@]}" 2>"$tools/errors" || status=$?
if [[ -s "$tools/errors" ]]; then
  cat "$tools/errors" >&2
  exit 1
fi
exit "$status"
