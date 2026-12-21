---
title: "Widget SDK, gateway and overlay boundaries"
docId: "developer.overlays"
translationKey: "developer.overlays"
locale: "en"
audience: "developer"
featureStatus: "experimental"
contentStatus: "reviewed"
sourceLocale: "en"
sourceRevision: "71da816a2370841a1f1ea2c96cfed7c96a55f1a7eeba1d9d3e613425853789af"
translationRevision: "71da816a2370841a1f1ea2c96cfed7c96a55f1a7eeba1d9d3e613425853789af"
order: 170
---

# Widget SDK, gateway and overlay boundaries {#widget-sdk-gateway-and-overlay-boundaries}

## Goal and prerequisites {#goal-and-prerequisites}

Build a widget that shares rendering between local preview and OBS output.

## Add a template {#add-a-template}

The desktop app ships without Event Gateway and OBS browser assets.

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

The installed plugin owns the editor, preview and browser sources. Verify each supported version with existing document URLs and legacy sources before upgrading.

## Recovery {#recovery}

For a blank local preview, inspect controller lifetime, schema defaults and stage sizing before weakening origin policy. For live output, inspect gateway health, widget credential and explicit gaps. A headless Chromium test does not prove OBS Browser Source acceptance. The [Widget SDK](https://github.com/RemakeLive/plugins-example-tiktools/tree/main/src/widgets) and shared protocol tests are the current implementation references.

## Operational details {#operational-details}

Run the real gateway suite in the plugin repository with Rust and Chromium installed. Verify the URL in OBS with live events separately.

```sh
bun x --no-install playwright test --config src/widgets/playwright.gateway.config.ts
```
