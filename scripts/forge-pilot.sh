#!/usr/bin/env bash
# Both passes use the same flags, environment, target, and JUnit output path.
set -euo pipefail
pass=${1:?Specify cold or warm}
case "$pass" in cold|warm) ;; *) exit 2 ;; esac
junit="$RUNNER_TEMP/forge-fast.xml"
log="$RUNNER_TEMP/forge-fast-$pass.log"
# The cold pass already validated its report. Never validate an old report.
rm -f -- "$junit"
echo "Forge pilot pass: $pass"
TIMEFORMAT='Forge build and test wall time: %3R s'
status=0
{ time node scripts/cargo-with-linker.mjs --forge test --fast --workspace --locked --test-threads 4 --no-fail-fast --junit "$junit"; } 2>&1 | tee "$log" || status=$?
python3 scripts/verify-forge-pilot.py "$junit"
if [[ "$pass" == warm ]]; then
  # Cargo writes progress to stderr; the log captures it even when the
  # Forge runner reads Cargo's JSON artifact messages from stdout.
  if LC_ALL=C sed -E $'s/\x1b\\[[0-9;]*[[:alpha:]]//g' "$log" | grep -E '^[[:space:]]*Compiling[[:space:]]' >/dev/null; then
    echo 'The second pass invoked compilation; this is not a warm build.' >&2
    exit 1
  fi
  echo 'Warm pass verified: no Cargo compilation reported.'
fi
exit "$status"
