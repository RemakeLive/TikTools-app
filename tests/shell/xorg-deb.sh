#!/usr/bin/env bash
# Test the installer or a CI binary and its adjacent production frontend.
set -euo pipefail
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
cp "$(dirname "$0")"/xorg/{Dockerfile,dummy.conf,startup.sh} "$work"
cp "$(dirname "$0")"/shared-x11.sh "$work"
mounts=()
if [[ $# == 1 && -f $1 && $1 == *.deb ]]; then
  stage=installer
  cp -- "$1" "$work/app.deb"
elif [[ $# == 2 && -f $1 && -x $1 && -f $2/index.html ]]; then
  stage=desktop
  mkdir -m 755 "$work/TikTools"
  install -m 755 "$1" "$work/TikTools/tiktools-desktop"
  cp -R "$2" "$work/TikTools/web"
  echo TikTools > "$work/.dockerignore"
  mounts=(--mount "type=bind,src=$work/TikTools,dst=/opt/TikTools,readonly")
else
  echo 'Supply a RemakeLive Studio .deb or a desktop executable and built web directory' >&2
  exit 2
fi
docker build --target "$stage" --iidfile "$work/image" "$work"
docker run --rm --network none --shm-size=512m "${mounts[@]}" "$(cat "$work/image")"
