# Temporary review build of remake-ui

This is the packed review candidate for https://github.com/RemakeLive/remake-ui/pull/35,
source commit 99d2df3d7df422149b55a98e90ebc97d70522b24.

SHA-256: d20fcf80119a10d2759135c23657f90f97406594e3a741ffa4c9fa1fda26101d

Built using bun run build and npm pack in remake-ui. It lets this
draft run its actual integration tests without publishing an unreviewed release.
Replace the file dependency with the official immutable release asset and remove
this temporary artifact before merging.
