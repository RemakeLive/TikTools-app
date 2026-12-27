#!/usr/bin/env bash
# Exercise the #517 Xcursor/Xrm realize path on a live X11 display.
# Builds and runs the gtk_x11_realize_probe example with xrdb cursor resources
# and an XSETTINGS daemon. Never changes the host display configuration.
set -euo pipefail
if [[ -z ${DISPLAY:-} ]]; then
  echo 'DISPLAY is required (or wrap with xvfb-run -a).' >&2
  exit 2
fi
root=$(cd "$(dirname "$0")/../.." && pwd)
export PATH="${HOME}/.bun/bin:/usr/local/cargo/bin:${PATH}"
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
mkdir -m 700 "$work/runtime" "$work/home"
export HOME="$work/home" XDG_RUNTIME_DIR="$work/runtime" XDG_CACHE_HOME="$work/cache"
mkdir -p "$XDG_CACHE_HOME"
export GDK_BACKEND=x11 XDG_SESSION_TYPE=x11 LANG=C.UTF-8 GIO_USE_VFS=local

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

settings=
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
fi
cleanup_settings() {
  if [[ -n $settings ]]; then
    kill "$settings" 2>/dev/null || :
    wait "$settings" 2>/dev/null || :
  fi
}
trap 'cleanup_settings; rm -rf -- "$work"' EXIT

xdpyinfo | grep -E 'vendor string|X.Org version|dimensions:' || true
xrdb -query | grep -E '^Xcursor\.|^Xft\.' || true

cd "$root"
node scripts/build/cargo-with-linker.mjs build -p tiktools-desktop --example gtk_x11_realize_probe --locked
binary=
for path in target/debug/examples/gtk_x11_realize_probe \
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
log="$work/probe.log"
"$binary" >"$log" 2>&1
grep -F 'X11_REALIZE_PROBE_OK' "$log"
echo "X11 realize probe passed (theme=${theme:-none})"
