# Temporary review build of remake-ui

This is the packed review candidate for https://github.com/RemakeLive/remake-ui/pull/35,
source commit d378bf4d501d97f53513672995d575e8476fc671.

SHA-256: 5652e286ec3ae4cb164c142f09cf3204131827ca5c16be93af8cd310875ed1db

Built using bun run build and npm pack in remake-ui. It lets this
draft run its actual integration tests without publishing an unreviewed release.
Replace the file dependency with the official immutable release asset and remove
this temporary artifact before merging.
