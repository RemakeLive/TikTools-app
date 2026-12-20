#!/bin/bash
set -eu
# Keep one invocation together when both lanes append at once (#308).
(
  flock -x 9
  printf '%s\n' "$@" >&9
) 9>> "$PROBE_ROOT/argv"
if [[ "$*" == *'frontend-lint-after-ci-selector' ]]; then
  touch "$PROBE_ROOT/lint-start"
  if [[ "${PROBE_CHECKS_ONLY:-false}" != true ]]; then
    for ((i=0;i<100;i++)); do [ ! -e "$PROBE_ROOT/browser-start" ] || break; sleep 0.02; done
    test -e "$PROBE_ROOT/browser-start"
  fi
  if [ "$PROBE_MODE" = lint-fails ]; then exit 7; fi
elif [[ "$*" == *'playwright install'* ]]; then
  touch "$PROBE_ROOT/browser-start"
  if [[ "${PROBE_BROWSER_ONLY:-false}" != true ]]; then
    for ((i=0;i<100;i++)); do [ ! -e "$PROBE_ROOT/lint-start" ] || break; sleep 0.02; done
    test -e "$PROBE_ROOT/lint-start"
  fi
elif [[ "$*" == *'frontend-build'* ]]; then
  test "$VITE_TIKTOOLS_DIAGNOSTICS" = 1
  [[ "$*" == *'playwright/.cache/e2e-web' ]]
elif [[ "$*" == *'e2e test'* ]]; then
  test "$TIKTOOLS_E2E_BUILT_APP" = 1
  touch "$PROBE_ROOT/browser-done"
elif [[ "$*" == 'run check:remake-ui' ]]; then
  echo remake-ui >> "$PROBE_ROOT/checks"
elif [[ "$*" == *'vitest run'* ]]; then
  if [[ "${PROBE_CHECKS_ONLY:-false}" != true ]]; then
    [[ "$*" == *'--maxWorkers=2' ]]
  fi
  echo vitest >> "$PROBE_ROOT/checks"
elif [[ "$*" == 'test '* ]]; then
  echo bun >> "$PROBE_ROOT/checks"
else
  echo "Unexpected command $*" >&2
  exit 9
fi
