#!/usr/bin/env bash
# Container only. Start a real Xorg server on the dummy video driver.
set -euo pipefail
export DISPLAY=:0 GDK_BACKEND=x11 XDG_SESSION_TYPE=x11 LANG=C.UTF-8
if [[ $(id -u) == 0 ]]; then
  dbus-uuidgen --ensure
  install -d -m 1777 /tmp/.X11-unix
  Xorg :0 -noreset -nolisten tcp -novtswitch -sharevts -logfile /tmp/X.log >/tmp/xorg 2>&1 &
  for _ in {1..50}; do
    if xdpyinfo >/dev/null 2>&1; then break; fi
    sleep .2
  done
  xdpyinfo >/dev/null || { tail -20 /tmp/X.log; exit 1; }
  xhost +SI:localuser:ubuntu
  exec runuser -u ubuntu -- env DISPLAY=:0 dbus-run-session -- bash /test/startup.sh
fi

cd "$HOME"
export GIO_USE_VFS=local TIKTOOLS_CLOUD_ORIGIN=""
XDG_RUNTIME_DIR=$(mktemp -d)
export XDG_RUNTIME_DIR
openbox >/tmp/openbox.log 2>&1 &
echo 'Xft/DPI 98304' > "$HOME/.xsettingsd"
xsettingsd >/tmp/settings 2>&1 &
settings=$!
echo 'Xft.dpi: 96' | xrdb -merge
for _ in {1..50}; do
  if xprop -root _NET_SUPPORTING_WM_CHECK | grep -q 'window id' && grep -q 'Took ownership' /tmp/settings; then break; fi
  sleep .2
done
xprop -root _NET_SUPPORTING_WM_CHECK | grep 'window id'
grep 'Took ownership' /tmp/settings
xdpyinfo | grep 'X.Org version'

for run in 1 2 3; do
  TIKTOOLS_HOME=$(mktemp -d)
  export TIKTOOLS_HOME TIKTOOLS_DATA_DIR="$TIKTOOLS_HOME/data" TIKTOOLS_IPC_NAME="test-$run"
  log="$TIKTOOLS_HOME/startup.log"
  tiktools-desktop >"$log" 2>&1 &
  app=$!
  visible() {
    kill -0 "$app" && xdotool search --onlyvisible --all --pid "$app" --name TikTools >/dev/null 2>&1
  }
  for _ in {1..100}; do
    if ! kill -0 "$app" 2>/dev/null || visible; then break; fi
    sleep .2
  done
  sleep 1
  if ! visible || ! grep 'frontend-ready: page Ready' "$log"; then
    tail -20 "$log"
    exit 1
  fi
  kill -0 "$settings"
  echo "Ubuntu Xorg startup $run passed"
  kill "$app"
  wait "$app" || :
done
