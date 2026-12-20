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
