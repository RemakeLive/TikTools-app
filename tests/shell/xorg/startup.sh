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
# Load an Xcursor theme so first gtk_widget_realize walks XGetDefault/Xrm —
# the #517 crash site that empty Xresources never hit under Xvfb.
theme=
for candidate in whiteglass redglass handhelds Adwaita; do
  if [[ -d /usr/share/icons/$candidate/cursors ]]; then
    theme=$candidate
    break
  fi
done
{
  echo 'Xft/DPI 98304'
  if [[ -n $theme ]]; then
    echo "Gtk/CursorThemeName \"$theme\""
    echo 'Gtk/CursorThemeSize 24'
  fi
} >"$HOME/.xsettingsd"
xsettingsd >/tmp/settings 2>&1 &
settings=$!
{
  echo 'Xft.dpi: 96'
  if [[ -n $theme ]]; then
    echo "Xcursor.theme: $theme"
    echo 'Xcursor.size: 24'
  fi
} | xrdb -merge
for _ in {1..50}; do
  if xprop -root _NET_SUPPORTING_WM_CHECK | grep -q 'window id' && grep -q 'Took ownership' /tmp/settings; then break; fi
  sleep .2
done
xprop -root _NET_SUPPORTING_WM_CHECK | grep 'window id'
grep 'Took ownership' /tmp/settings
xdpyinfo | grep 'X.Org version'
xrdb -query | grep -E '^Xcursor\.' || true

export PATH="/opt/TikTools:$PATH"
bash /test/shared-x11.sh "$(command -v tiktools-desktop)"
kill -0 "$settings"
