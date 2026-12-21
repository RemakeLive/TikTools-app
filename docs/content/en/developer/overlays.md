---
title: "Widget SDK, gateway and overlay boundaries"
docId: "developer.overlays"
translationKey: "developer.overlays"
locale: "en"
audience: "developer"
featureStatus: "experimental"
contentStatus: "reviewed"
sourceLocale: "en"
sourceRevision: "31a30d62964b12e545c79730c87f9732056c404e1f6fc971874ddebc3086f526"
translationRevision: "31a30d62964b12e545c79730c87f9732056c404e1f6fc971874ddebc3086f526"
order: 170
---

# Widget SDK, gateway and overlay boundaries {#widget-sdk-gateway-and-overlay-boundaries}

## Goal and prerequisites {#goal-and-prerequisites}

Build a widget that shares rendering between local preview and OBS output. Use the installed Vue toolchain and understand [events](events.md). Local preview needs no gateway or account credential. Live widget output requires the separately installed event-gateway plugin and its widget-scoped credential.

## Add a template {#add-a-template}

The desktop app ships without Event Gateway and OBS browser assets. Local preview stays available.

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

Built-in local previews and the widget SDK are implemented. Cloud overlay editing and `cloud-overlay` source code exist, but real OBS validation, artwork/live-source coverage and package application retain limits. Overlay Changes is an unmerged follow-up. Rankings remains hidden in normal application navigation even though ranking widget code exists.

## Recovery {#recovery}

For a blank local preview, inspect controller lifetime, schema defaults and stage sizing before weakening origin policy. For live output, inspect gateway health, widget credential and explicit gaps. A headless Chromium test does not prove OBS Browser Source acceptance. The [Widget SDK](https://github.com/RemakeLive/plugins-example-tiktools/tree/main/src/widgets) and shared protocol tests are the current implementation references.

## Operational details {#operational-details}

Run the real gateway suite in the plugin repository with Rust and Chromium installed. Verify the URL in OBS with live events separately.

```sh
bun x --no-install playwright test --config src/widgets/playwright.gateway.config.ts
```
