# Web API Lab

The built-in development fixture exercises real DOM and browser APIs when
the local acceptance harness explicitly opts in. It cannot be opted in
by a plugin manifest or in a production build. The local command is
documented in [the lab guide](../README.md). The normal frontend browser
suite tests iframe fallback without the laboratory switch.

## First-party migration inventory

At plugins-example-tiktools revision `047795718bfe66de255157ab3e7fcd9533145e14`,
three distributed plugins have custom web UI:

- Remote Control: status and controlled start/stop on disposable loopback state.
- SonicBoom Server and TTS: settings, actions, locale/theme, teardown, queue
  behavior and actual playback in the packaged Linux app.

Peak and REPO have legacy declarative connection screens. Test their
replacement before removal. The eight packages without UI need no
render-mode change.

The production rollout still needs canonical SDK manifest support and
native approval bound to the exact verified artifact.
