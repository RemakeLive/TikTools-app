#!/usr/bin/env bash
# Read-only preflight. Authenticate the public feed before using its version.
set -euo pipefail
: "${TIKTOOLS_UPDATE_PUBLIC_KEY:?Set the public updater key}"
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
export TIKTOOLS_VERIFY_UPDATE_BIN="$PWD/target/debug/verify-update"
repo=RemakeLive/TikTools-app
base="https://remakelive.github.io/TikTools-app/updates/stable.json"
fetch() {
  curl --fail --silent --show-error --location --proto '=https' --retry 2 --max-time 300 "$1" -o "$2"
}
fetch "$base" "$work/update.json"
fetch "$base.sig" "$work/update.json.sig"
"$TIKTOOLS_VERIFY_UPDATE_BIN" manifest "$work/update.json" "$work/update.json.sig"
version=$(jq -er '.version' "$work/update.json")
[[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]
export RELEASE_TAG="v$version"
export RELEASE_REPO="$repo"
# Reconstruct the historical signed bytes exactly. Always download the real
# assets and manifests from the canonical owner, including transferred tags.
if [[ "$version" = 4.7.0 ]]; then
  export RELEASE_REPO=nglmercer/TikTools-app
fi
export TIKTOOLS_RELEASE_MANIFESTS="$work"
for file in Cargo.toml package.json Packager.toml; do
  fetch "https://raw.githubusercontent.com/$repo/$RELEASE_TAG/$file" "$work/$file"
done
for target in windows-x86_64 linux-x86_64; do
  case "$target" in
    windows-x86_64) name="TikTools-$version-windows-x86_64-installer.exe" ;;
    linux-x86_64) name="TikTools-$version-x86_64-installer.AppImage" ;;
  esac
  fetch "https://github.com/$repo/releases/download/$RELEASE_TAG/$name" "$work/$name"
  jq -er --arg target "$target" '.platforms[$target].signature' "$work/update.json" > "$work/$name.sig"
done
bun scripts/release/generate-update-manifest.ts --verify "$work"
