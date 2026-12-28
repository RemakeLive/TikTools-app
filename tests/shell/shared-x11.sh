#!/usr/bin/env bash
# Run from an existing X11 session. Never change the display or its settings.
set -euo pipefail
if [[ $# != 1 || ! -x $1 || -z ${DISPLAY:-} || $EUID == 0 ]]; then
  echo 'Run as the desktop user with the path to a trusted tiktools-desktop executable.' >&2
  exit 2
fi
binary=$(realpath "$1")
xdpyinfo | grep -E 'vendor string|X.Org version|XWAYLAND|dimensions:'
xprop -root _NET_SUPPORTING_WM_CHECK | grep 'window id'
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
mkdir -m 700 "$work/runtime"
env -i PATH="$PATH" HOME="$work" XDG_RUNTIME_DIR="$work/runtime" LANG=C.UTF-8 \
  DISPLAY="$DISPLAY" XAUTHORITY="${XAUTHORITY:-$HOME/.Xauthority}" \
  GDK_BACKEND=x11 XDG_SESSION_TYPE=x11 GIO_USE_VFS=local TIKTOOLS_CLOUD_ORIGIN="" \
  dbus-run-session -- bash -s -- "$binary" <<'SESSION'
set -euo pipefail
cd "$HOME"
stop_app() {
  if [[ -n ${app:-} ]]; then
    kill "$app" 2>/dev/null || :
    wait "$app" || :
    app=
  fi
}
trap stop_app EXIT
for run in 1 2 3; do
  export TIKTOOLS_HOME="$HOME/profile-$run" TIKTOOLS_IPC_NAME="x11-smoke-$$-$run"
  export TIKTOOLS_DATA_DIR="$TIKTOOLS_HOME/data"
  log="$HOME/start-$run.log"
  "$1" >"$log" 2>&1 &
  app=$!
  visible() {
    kill -0 "$app" && xdotool search --onlyvisible --all --pid "$app" --name "RemakeLive Studio" >/dev/null 2>&1
  }
  for _ in {1..100}; do
    if ! kill -0 "$app" 2>/dev/null || (visible && grep -q 'frontend-ready: page Ready' "$log"); then break; fi
    sleep .2
  done
  sleep 1
  if ! visible || ! grep 'frontend-ready: page Ready' "$log"; then
    tail -20 "$log"
    exit 1
  fi
  echo "Shared X11 startup $run passed"
  stop_app
done
SESSION
