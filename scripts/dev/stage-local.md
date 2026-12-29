# Display Stage Alerts on this computer

Use the desktop host as a local, read-only browser source. The launcher
renders the same 3D card or caption as the web player without a cloud session.

1. Save a desktop Stage Alerts v2 export or portable `overlay/v1` file. A web
   download from **Settings → Account & Cloud** works too. Keep it outside
   the checkout. The limit is 64 KiB. Omit local artwork, which needs the
   desktop asset store.
2. Run `bun ci` in this checkout and connect RemakeLive Studio desktop to a LIVE. With
   the RemakeLive Studio CLI on your PATH, start **one** of the following commands in a
   private terminal.

   **Desktop automations** — Install Stage Alerts and link **Show alert** to an
   event. Set its target document to the exact ID of the exported project.
   Use the action's message and duration with the project's visual settings.

   ```sh
   tiktools api events --topics plugin.event | bun scripts/dev/stage-local.ts "$HOME/Downloads/stage-alerts.json" actions
   ```

   **Direct LIVE feed** — Choose `gift`, `follow` or `chat` to display that
   event using the saved scene's message and timing. Omit the last argument
   to use the first portable scene or the desktop project's gift scene.
   Gift streaks appear after the final update. This mode bypasses automation
   rules.

   ```sh
   tiktools api events --topics live.event | bun scripts/dev/stage-local.ts "$HOME/Downloads/stage-alerts.json" gift
   ```

3. In your streaming app, add a **Browser** or **Link** source at 800 × 450. Paste the complete private URL
   from the terminal, including the fragment. Keep it out of recordings, logs
   and shared scene collections. The background stays transparent until a
   matching event arrives. No past events replay when opening the source.
4. Stop the command with Ctrl+C. Restart to load a changed file, then replace
   the URL in each source. Each run creates a new key. Use the web editor's own URL
   when you want a hosted source.

## Embed in a trusted local scene

A standalone browser source or WebView needs no extra option. For an iframe,
allow one trusted parent origin when launching the renderer. For example, if
your own scene runs at `http://127.0.0.1:4567`, use the following command.

```sh
tiktools api events --topics live.event | STAGE_EMBED_ORIGIN=http://127.0.0.1:4567 bun scripts/dev/stage-local.ts "$HOME/Downloads/stage-alerts.json" gift
```

Set the iframe source privately at runtime. Its parent can read the URL,
so keep it out of public HTML and shared scene files. All ancestor frames must
match that origin. A sandbox needs `allow-scripts allow-same-origin` for this
cross-origin player. The host gets no direct API access. Use an exact HTTPS
origin or HTTP loopback (`127.0.0.1` or `localhost` with a port), without a
path or trailing slash. Browser network policies can block access from public
pages to loopback. In that case open the local URL directly as a browser source
or use the hosted player. Restart without the variable to disable embedding.
