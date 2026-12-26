#!/usr/bin/env bash
# Send only the test scripts and the selected local installer to Docker.
set -euo pipefail
if [[ $# != 1 || ! -f $1 || $1 != *.deb ]]; then
  echo 'Supply one locally built TikTools .deb' >&2
  exit 2
fi
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
cp "$(dirname "$0")"/xorg/{Dockerfile,dummy.conf,startup.sh} "$work"
cp -- "$1" "$work/app.deb"
docker build --iidfile "$work/image" "$work"
docker run --rm --network none --shm-size=512m "$(cat "$work/image")"
