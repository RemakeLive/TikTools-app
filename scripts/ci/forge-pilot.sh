#!/usr/bin/env bash
# Both passes use the same flags and store, but separate output directories.
set -euo pipefail
pass=${1:?Specify ci, cold or warm}
case "$pass" in ci|cold|warm) ;; *) exit 2 ;; esac
junit="$RUNNER_TEMP/forge-fast.xml"
log="$RUNNER_TEMP/forge-fast-$pass.log"
# The cold pass already validated its report. Never validate an old report.
rm -f -- "$junit"
if [[ "$pass" == warm ]]; then
  export TIKTOOLS_FORGE_STORE_PROBE=1
  # Do not let a previous probe's Cargo fingerprints stand in for a store hit.
  for output in probe-target probe-build; do
    if [[ -e ".tiktools-forge/v0.2.3/$output" || -L ".tiktools-forge/v0.2.3/$output" ]]; then
      echo 'The cache probe requires clean Cargo output directories.' >&2
      exit 1
    fi
  done
fi
packages=(--workspace)
if [[ "$pass" == ci && -n "${TIKTOOLS_CI_RUST_CRATES:-}" ]]; then
  IFS=, read -ra names <<< "$TIKTOOLS_CI_RUST_CRATES"
  packages=()
  for name in "${names[@]}"; do
    [[ "$name" =~ ^[a-zA-Z0-9_-]+$ ]] || exit 2
    packages+=(-p "$name")
  done
fi
echo "Forge pilot pass: $pass"
TIMEFORMAT='Forge build and test wall time: %3R s'
status=0
{ time node scripts/build/cargo-with-linker.mjs --forge test --fast "${packages[@]}" --locked --test-threads 4 --no-fail-fast --junit "$junit"; } 2>&1 | tee "$log" || status=$?
python3 scripts/ci/verify-forge-pilot.py "$junit" "$pass"
if [[ "$pass" == warm ]]; then
  # Cargo still says "Compiling" when Forge restores units; use Forge's summary.
  if ! LC_ALL=C sed -E $'s/\x1b\\[[0-9;]*[[:alpha:]]//g' "$log" |
    grep -E '^forge: [1-9][0-9]* units? from the store' >/dev/null; then
    echo 'Expected Forge store hits with clean Cargo output.' >&2
    exit 1
  fi
  echo 'Warm pass verified: Forge restored compiled units.'
fi
exit "$status"
