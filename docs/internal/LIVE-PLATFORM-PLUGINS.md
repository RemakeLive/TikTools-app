# Live platform plugins

New LIVE platforms use the [shared provider SDK](https://github.com/RemakeLive/tiktools-provider-sdk). See the [packaging guide](../../providers/README.md) for standalone providers. Twitch and TikTok run as independent processes managed through Connections.

This document covers the older plugin ingestion path, retained for compatibility. A provider plugin owns the following responsibilities.

- transport, authentication, reconnect and rate-limit behavior;
- provider parsing and validation of provider-specific wire data;
- mapping into the versioned `tiktools-live` ingestion contract;
- provider-specific configuration UI in its own plugin page.

The host remains authoritative for everything that can affect users or money-like counters:

- the `live.ingest` capability and reserved `live.*` namespace;
- ingestion schema/session/payload validation and bounded deduplication;
- platform, session, connection, timestamp, identity and authority stamping;
- feed projection, automation dispatch, points, persistence and analytics;
- compatibility from native `tiktok.*` events into generic `live.*` triggers.

A plugin must never write points, feed rows, analytics or `live.*` automation events directly. It emits `platform.live.ingest` batches. If the manifest does not declare both `events.publish` and `live.ingest`, the host drops the batch.

## Ingestion contract

The shared crate [tiktools-live](https://github.com/RemakeLive/tiktools-provider-sdk/tree/main/tiktools-live) is the contract and template for new providers. Batches use `schemaVersion: 1` and up to 96 messages, but plugins should also account for the host plugin-event byte limit; the Twitch reference uses batches of 32 IRC-derived messages.

Message kinds:

- `session_start`: declares a plugin-scoped stream, channel and supported capabilities.
- `session_state`: reports reconnecting/error state with bounded retry metadata.
- `session_end`: ends the stream, optionally with a structured provider error.
- `gap`: explicitly reports lost provider events.
- `event`: carries one canonical `LiveEventInput`.

Canonical payload kinds are `chat`, `follow`, `subscription`, `gift`, `like`, `share`, `join`, `room_stats`, `connected` and `disconnected`. Provider-specific metadata belongs in `extensions` under a provider key; monetary amounts keep their original decimal string and `unit` (for example `twitch_bits`) and are never coerced into TikTok diamonds.

Provider user IDs must be stable provider IDs, not display names or lossy JavaScript numbers. The host derives collision-resistant platform-qualified keys.

## Minimal manifest shape

```json
{
  "id": "example.platform",
  "runtime": "process",
  "entry": "example-platform-plugin",
  "capabilities": ["events.publish", "live.ingest"],
  "eventTypes": [
    { "type": "platform.live.ingest", "title": { "default": "Live ingestion" } }
  ],
  "ui": {
    "apiVersion": 1,
    "mode": "declarative",
    "pages": [{ "id": "main", "title": { "default": "Example Platform" }, "body": { "type": "stack", "children": [] } }]
  }
}
```

The page is surfaced as a normal plugin tab by the existing shell navigation. Connection controls should be plugin actions (`connect`, `disconnect`, `status`); secrets belong in the plugin settings schema with `"secret": true` or in action fields and must never appear in emitted events or logs.

## Runtime status surface

A live-platform `status` action should return a small structured result in addition to its human summary:

```json
{
  "phase": "stopped|connecting|connected|reconnecting|failed",
  "workerRunning": false,
  "channel": "example",
  "message": "Connected to #example",
  "error": { "code": "transport", "message": "..." },
  "reconnectAttempt": 0,
  "retryAfterMs": null,
  "updatedAt": 0
}
```

Declarative pages render that result with the generic `action-status` node. The node owner-scopes and polls one declared plugin action (1–60 seconds); it is not a platform-specific UI node. `stateKey` may publish the phase to page-local state, and buttons may use `disabledWhen` against that local value so incompatible lifecycle actions are disabled without expressions or plugin-supplied markup:

```json
{
  "type": "action-status",
  "action": { "type": "plugin-action", "actionType": "example.platform.status" },
  "pollMs": 2000,
  "stateKey": "connectionPhase"
}
```

CLI action calls remain dry-run unless `--live` is passed. Use `target/debug/tiktools --json plugin action example.platform.status --live` when verifying real runtime state.

## Twitch provider

The standalone [Twitch provider](https://github.com/RemakeLive/tiktools-provider-twitch)
replaces the old app-local plugin reference. In Connections, select Twitch
and enter a channel. An already-installed `tiktools.twitch` plugin is not
uninstalled, disabled, or migrated automatically. Its old page remains
available when the provider is unavailable; when the provider can connect,
the sidebar omits the duplicate page and old links open Connections. The
provider does not automatically reuse the legacy plugin's settings or rules.

## Provider implementation checklist

1. Depend on `tiktools-live` and emit exactly its versioned batch shape.
2. Declare `events.publish`, `live.ingest` and `platform.live.ingest`.
3. Keep provider IDs stable and input bounded before sending.
4. Declare truthful capabilities in `session_start`; the host rejects events outside them.
5. Use provider source IDs whenever available so host deduplication can suppress reconnect replays.
6. Never invent unsupported event types or convert monetary units.
7. Queue locally with a hard bound and emit `gap` instead of growing memory.
8. Own reconnects in the plugin; report state instead of silently hiding interruptions.
9. Keep secrets out of events, extensions, logs and summaries.
10. Test malformed input, replayed source IDs, reconnects and batch boundaries before publishing the plugin.
