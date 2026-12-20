# Vue plugin UI without an iframe: developer experiment

This opt-in, standalone fixture compiles a checked-in Vue single-file component, runs it in a native QuickJS child process, and renders its view in a host-owned DOM container. The fixture uses a slider, a watcher, and state shared between two tabs. It does not change the existing TikTools plugin launcher or load installed plugins.

## Run

From the repository root, use the workspace dependencies already installed by Bun, Node.js, and a separately built native QuickJS executable (tested with QuickJS commit `6daaa0f12ac4614ffe81376f6f86cc962d4693e7`, built with `make qjs` in its own checkout).

~~~sh
out="$(mktemp -d)"
export QJS=/absolute/path/to/qjs
node experiments/no-iframe/build.mjs "$out"
node experiments/no-iframe/smoke.mjs "$out"
node "$out/server.mjs"
~~~

Open the loopback URL printed by the server. Adjust the slider, switch tabs, and apply the preset. Stop the server with Ctrl+C. In another terminal run `node experiments/no-iframe/dom-smoke.mjs <printed-url>` for the simulated DOM assertion. Both tests use the real native child process. The main app does not compile or link QuickJS for this experiment.

## Boundaries

- This preview runs **only the checked-in, trusted fixture**. Do not substitute untrusted scripts. The standalone QuickJS CLI is not an OS security sandbox. The browser host does not execute guest JavaScript or insert guest HTML; it creates a fixed set of elements, applies allowed attributes, and forwards limited events. No native TikTools broker, extension SDK, external services, or user data are connected.
- The browser preview uses a single in-memory session for its local developer. This is not the plugin lifecycle or production transport. The experiment does not enable any app setting or change the default iframe path.
- The earlier SonicBoom comparison is separate evidence. This fixture does not ship SonicBoom or assert its compatibility, HTML authoring parity, audio parity, third-party isolation, or native WebView behavior.

## App integration and acceptance

The TikTools **Text to Speech** page for the installed and enabled SonicBoom
plugin also supports an opt-in host-rendered preview. This is a host-owned Vue
implementation of a subset of the SonicBoom UI and does not use this
standalone QuickJS fixture. It uses the same scoped control API as the
original UI for provider and voice discovery and for the existing speak,
pause, resume, skip, and stop actions. The original plugin view remains
the default and its controls are unchanged. To open the host-rendered view
in a test profile, open the installed SonicBoom TTS tab and append
`?sonicboomUi=host` to the hash route
(`#/plugins/sonicboom.server/tts?sonicboomUi=host`). Select **Original
plugin view** to return without restarting the app. No credentials are
changed by switching views.

The focused UI tests assert scoped RPC parameters, payloads, failure handling,
and cancellation on unmount. The Chromium test uses the app bundle and an
emulated host transport to check navigation and the fallback view. Neither
test exercises the native broker or asserts synthesized audio.

Before changing the default or migrating another plugin:

1. Install the current published SonicBoom plugin in a disposable native
   TikTools profile. Start an authenticated loopback SonicBoom server with
   an actual speech model and a controlled audio output.
2. In both views, choose the same provider and voice, speak the same sample,
   and verify non-silent audio from the server, not just an action receipt.
   Exercise pause, resume, skip and stop with a second queued sample. Record
   the plugin and server versions, authorization outcome, and the audio sink.
3. Check switching views, plugin disable/enable, lifecycle recovery, and
   invalid credentials. Verify that other plugins still use their original
   mount paths. Use a separate offline chat session for automated speech
   and test suppression and replay without relying on a live account.

An in-process view of third-party Vue or HTML is not enabled. Supporting
that authoring model needs a production guest worker with restricted
capabilities, an explicit rendering contract, and separate security and
compatibility verification; the host-owned view is not a substitute for it.
