---
title: "Widget SDK, gateway and overlay boundaries"
docId: "developer.overlays"
translationKey: "developer.overlays"
locale: "en"
audience: "developer"
featureStatus: "experimental"
contentStatus: "reviewed"
sourceLocale: "en"
sourceRevision: "6c02029c6073690754d3dda71575f72e0e7aae40c2a5269c605c824155c45411"
translationRevision: "6c02029c6073690754d3dda71575f72e0e7aae40c2a5269c605c824155c45411"
order: 170
---

# Widget SDK, gateway and overlay boundaries {#widget-sdk-gateway-and-overlay-boundaries}

## Goal and prerequisites {#goal-and-prerequisites}

Build a widget that shares rendering between local preview and OBS output.

## Add a template {#add-a-template}

Open **Gateway → Widgets** in the desktop app. The built-in editor previews templates without scripts locally, even without Event Gateway. Scripted previews and live OBS output require the plugin to be running.

Save a Vue template in the editor and copy its OBS URL. The runtime loads the saved document by ID. To change a behavior, edit `src/widgets/runtime/behavior/factory.ts` and its samples in the plugin repository. Run these commands there.

[RemakeLive/plugins-example-tiktools](https://github.com/RemakeLive/plugins-example-tiktools)

```sh
bun install --frozen-lockfile
bun run widgets
bun run test
```

## Gateway protocol {#gateway-protocol}

`src/widgets/shared/gateway-client.ts` owns authentication, subscriptions, heartbeat, reconnect and gap reporting. Widgets consume canonical domain envelopes, not TikTok directly. The widget endpoint is `/ws/widgets`; it differs from the full external gateway client surface. Parse envelopes through the shared parser and preserve credential boundaries instead of passing a full gateway token through the main WebView.

## Expected result and status {#expected-result-and-status}

Test the saved document URL and any existing browser sources in OBS before going live.

## Recovery {#recovery}

For a blank local preview, inspect controller lifetime, schema defaults and stage sizing before weakening origin policy. For live output, inspect gateway health, widget credential and explicit gaps. A headless Chromium test does not prove OBS Browser Source acceptance. The [Widget SDK](https://github.com/RemakeLive/plugins-example-tiktools/tree/main/src/widgets) and shared protocol tests are the current implementation references.

## Operational details {#operational-details}

Run the real gateway suite in the plugin repository with Rust and Chromium installed. Verify the URL in OBS with live events separately.

```sh
bun x --no-install playwright test --config src/widgets/playwright.gateway.config.ts
```
