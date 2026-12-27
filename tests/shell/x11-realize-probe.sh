#!/usr/bin/env bash
# Exercise the #517 Xcursor/Xrm realize path on a private X11 display.
# Default: Xvfb. Pass --xorg to use Xorg with the dummy video driver.
set -euo pipefail

server=xvfb
case "${1:-}" in
  '') ;;
  --xorg) server=xorg ;;
  *)
    echo 'Usage: bash tests/shell/x11-realize-probe.sh [--xorg]' >&2
    exit 2
    ;;
esac
if [[ $# -gt 1 ]]; then
  echo 'Usage: bash tests/shell/x11-realize-probe.sh [--xorg]' >&2
  exit 2
fi

root=$(cd "$(dirname "$0")/../.." && pwd)
export PATH="${HOME}/.bun/bin:${PATH}"
work=$(mktemp -d)
settings=
xserver=

cleanup() {
  if [[ -n $settings ]]; then
    kill "$settings" 2>/dev/null || :
    wait "$settings" 2>/dev/null || :
  fi
  if [[ -n $xserver ]]; then
    kill "$xserver" 2>/dev/null || :
    wait "$xserver" 2>/dev/null || :
  fi
  rm -rf -- "$work"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

# Build before isolating HOME so rustup and Cargo retain their original paths.
cd "$root"
node scripts/build/cargo-with-linker.mjs build -p tiktools-desktop --example gtk_x11_realize_probe --locked
binary=
target_dir=${CARGO_TARGET_DIR:-target}
for path in "$target_dir/debug/examples/gtk_x11_realize_probe" \
  .tiktools-forge/*/target/debug/examples/gtk_x11_realize_probe; do
  if [[ -x $path ]]; then
    binary=$path
    break
  fi
done
if [[ -z $binary ]]; then
  echo 'built gtk_x11_realize_probe binary not found' >&2
  exit 1
fi
binary=$(realpath "$binary")

mkdir -m 700 "$work/runtime" "$work/home"
export HOME="$work/home" XDG_RUNTIME_DIR="$work/runtime" XDG_CACHE_HOME="$work/cache"
mkdir -p "$XDG_CACHE_HOME"
export GDK_BACKEND=x11 XDG_SESSION_TYPE=x11 LANG=C.UTF-8 GIO_USE_VFS=local
unset XAUTHORITY WAYLAND_DISPLAY

# Always use a private server: xrdb and XSETTINGS affect the whole display.
if [[ $server == xorg ]]; then
  number=
  for candidate in $(seq 90 199); do
    if [[ ! -e /tmp/.X11-unix/X$candidate && ! -e /tmp/.X$candidate-lock ]]; then
      number=$candidate
      break
    fi
  done
  if [[ -z $number ]]; then
    echo 'No free display for the private Xorg server' >&2
    exit 1
  fi
  export DISPLAY=:$number
  Xorg "$DISPLAY" -noreset -nolisten tcp -novtswitch -sharevts \
    -config "$root/tests/shell/xorg/dummy.conf" -logfile "$work/Xorg.log" \
    >"$work/xserver.log" 2>&1 &
  xserver=$!
else
  # Keep loaded resources when xrdb disconnects before the probe connects.
  Xvfb -displayfd 3 -screen 0 1280x800x24 -nolisten tcp -noreset \
    3>"$work/display" >"$work/xserver.log" 2>&1 &
  xserver=$!
  for _ in {1..50}; do
    if [[ -s $work/display ]] || ! kill -0 "$xserver" 2>/dev/null; then break; fi
    sleep .1
  done
  if [[ ! -s $work/display ]]; then
    echo 'Private Xvfb server did not start' >&2
    cat "$work/xserver.log" >&2
    exit 1
  fi
  read -r number <"$work/display"
  export DISPLAY=:$number
fi

ready=0
for _ in {1..50}; do
  if ! kill -0 "$xserver" 2>/dev/null; then break; fi
  if xdpyinfo >/dev/null 2>&1; then
    ready=1
    break
  fi
  sleep .1
done
if [[ $ready != 1 ]]; then
  echo "Private $server server did not start" >&2
  cat "$work/xserver.log" >&2
  if [[ -f $work/Xorg.log ]]; then tail -20 "$work/Xorg.log" >&2; fi
  exit 1
fi

# Prefer a real theme so XcursorLibraryLoadCursor walks XGetDefault/Xrm.
theme=
for candidate in Adwaita whiteglass redglass handhelds; do
  if [[ -d /usr/share/icons/$candidate/cursors ]]; then
    theme=$candidate
    break
  fi
done
{
  echo 'Xft.dpi: 96'
  echo 'Xft.antialias: 1'
  if [[ -n $theme ]]; then
    echo "Xcursor.theme: $theme"
    echo 'Xcursor.size: 24'
  fi
} | xrdb -merge

settings_log=$work/xsettings.log
if command -v xsettingsd >/dev/null; then
  {
    echo 'Xft/DPI 98304'
    if [[ -n $theme ]]; then
      echo "Gtk/CursorThemeName \"$theme\""
      echo 'Gtk/CursorThemeSize 24'
    fi
  } >"$HOME/.xsettingsd"
  xsettingsd >"$settings_log" 2>&1 &
  settings=$!
  for _ in {1..50}; do
    if grep -q 'Took ownership' "$settings_log" 2>/dev/null; then
      break
    fi
    sleep .1
  done
  if ! grep -q 'Took ownership' "$settings_log"; then
    echo 'XSETTINGS daemon did not take ownership' >&2
    cat "$settings_log" >&2
    exit 1
  fi
fi

xdpyinfo | grep -E 'vendor string|X.Org version|dimensions:' || true
xrdb -query | grep -E '^Xcursor\.|^Xft\.'
xrdb -query | grep -q '^Xft\.dpi:'

log="$work/probe.log"
if ! timeout 30 "$binary" >"$log" 2>&1; then
  cat "$log" >&2
  exit 1
fi
if ! grep -F 'X11_REALIZE_PROBE_OK' "$log"; then
  cat "$log" >&2
  exit 1
fi
echo "X11 realize probe passed (theme=${theme:-none})"
