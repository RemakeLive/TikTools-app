<span id="tiktools"></span><span id="tiktools-"></span>
# RemakeLive Studio

Follow TikTok LIVE chat, reward viewers with points, and trigger alerts in OBS.
Sign in to use the web app or run Studio locally on Windows and Linux without an account.
Desktop includes TikTok LIVE and Twitch. The experimental [Kick provider](https://github.com/RemakeLive/remakelive-studio-provider-kick) requires a local build.
The command line works with Termux on Android.

[Open the web app](https://remakelive.stream/remakelive-studio/app/) ·
[Download a release](https://github.com/RemakeLive/remakelive-studio/releases) ·
[Latest stable](https://github.com/RemakeLive/remakelive-studio/releases/latest) ·
[Interactive demo](https://remakelive.stream/remakelive-studio/demo/)

[![RemakeLive Studio: connect to a LIVE, watch events, automate reactions and reward viewers](https://remakelive.stream/remakelive-studio/social/remakelive-studio-en.jpg)](https://remakelive.stream/remakelive-studio/demo/)

Documentation in your language:
[English](https://remakelive.stream/remakelive-studio/en/user/) ·
[Español](https://remakelive.stream/remakelive-studio/es/user/) ·
[Português](https://remakelive.stream/remakelive-studio/pt/user/) ·
[Français](https://remakelive.stream/remakelive-studio/fr/user/) ·
[简体中文](https://remakelive.stream/remakelive-studio/zh/user/) ·
[日本語](https://remakelive.stream/remakelive-studio/ja/user/)

<span id="what-it-includes"></span><span id="what-it-includes-"></span>
<span id="quick-start"></span><span id="quick-start-"></span>

## For users

**Upgrading from TikTools?** Back up your profile. Once a `RemakeLive-Studio-…` installer appears in Releases, install it manually once and check your profile after restarting. [Update instructions](https://remakelive.stream/remakelive-studio/en/user/updates.html)

1. **Install** — pick a release asset for your system and follow the
   [installation guide](https://remakelive.stream/remakelive-studio/en/user/installation.html).
2. **Connect** — enter a creator who is LIVE in
   [your first LIVE](https://remakelive.stream/remakelive-studio/en/user/first-live.html).
3. **Explore** — feed, points, automations and plugins:

| Guide | What it covers |
| --- | --- |
| [Live feed](https://remakelive.stream/remakelive-studio/en/user/live/feed.html) | Inspect events, filters and the viewer inspector |
| [Points](https://remakelive.stream/remakelive-studio/en/user/points/rules.html) | Viewer point rules, rankings and statistics |
| [Automations](https://remakelive.stream/remakelive-studio/en/user/automations/) | Events, actions, variables and templates |
| [Plugins](https://remakelive.stream/remakelive-studio/en/user/plugins/) | Install optional integrations |
| [Cloud](https://remakelive.stream/remakelive-studio/en/user/cloud/account.html) | Account, cloud backups with restore review, plan usage and shared library |
| [Settings](https://remakelive.stream/remakelive-studio/en/user/preferences/) | Preferences, local backups and restores |
| [Termux](https://remakelive.stream/remakelive-studio/en/user/termux.html) | Native CLI workflow on Android |
| [Updates](https://remakelive.stream/remakelive-studio/en/user/updates.html) | Manual updates and their limits |

Something broken? In the desktop app, Diagnostics has no sidebar entry: select
**View logs** on the failing status (LIVE connection, plugin server, account or
update) to open it on the related entries, then start with the recovery section
of the matching guide.

<span id="documentation"></span><span id="documentation-"></span>

## Documentation site and demo

The full documentation, landing page and an interactive demo with
fictional data are published at
[remakelive.stream/remakelive-studio](https://remakelive.stream/remakelive-studio/).
Documentation sources live in
[RemakeLive/remakelive-studio-site](https://github.com/RemakeLive/remakelive-studio-site);
this repo publishes the demo bundle and the `api/v1/` data contract it
consumes. To run the demo locally:

```sh
bun scripts/task.ts demo dev
```

Then open the demo at `http://127.0.0.1:4174/remakelive-studio/demo/`. Details:
[docs and demo development](https://remakelive.stream/remakelive-studio/en/developer/demo.html).

<span id="commands"></span><span id="commands-"></span>
<span id="development-quality"></span><span id="development--quality"></span><span id="development--quality-"></span>
<span id="project-layout"></span><span id="project-layout-"></span>
<span id="runtime-plugin-model"></span><span id="runtime-plugin-model-"></span>
<span id="data-and-privacy"></span><span id="data-and-privacy-"></span>

## For developers

Requirements: Bun 1.5.0, Rust 1.95+, platform toolchain per
[development setup](https://remakelive.stream/remakelive-studio/en/developer/setup.html).

```sh
bun ci          # install from the committed lockfile
bun run start   # desktop host + Vite dev server
```

| Guide | What it covers |
| --- | --- |
| [Developer overview](https://remakelive.stream/remakelive-studio/en/developer/) | Architecture and how to choose your dev loop |
| [Minimal cloud SDK and CLI](crates/tiktools-minimal-cloud/README.md) | Run the experimental Rust client against a disposable local server |
| [Setup](https://remakelive.stream/remakelive-studio/en/developer/setup.html) | Platform toolchains and first build |
| [Testing](https://remakelive.stream/remakelive-studio/en/developer/testing.html) | Unit, contract, E2E and site verification |
| [Control API](https://remakelive.stream/remakelive-studio/en/developer/control-api.html) | Typed JSON-RPC surface every client uses; [versioned schemas](contracts/README.md) |
| [Agents & SDK](https://remakelive.stream/remakelive-studio/en/developer/agents.html) | Build scripts/agents against the host |
| [LIVE providers](providers/README.md) | Bundle, replace or develop a standalone LIVE provider |
| [Plugins](https://remakelive.stream/remakelive-studio/en/developer/plugins/quickstart.html) | Author runtime plugin packages |
| [Frontend](https://remakelive.stream/remakelive-studio/en/developer/frontend.html) | Vue structure, stores and conventions |
| [Contributing](https://remakelive.stream/remakelive-studio/en/developer/contributing.html) | Checks, CI requirements and release policy |

Example plugins live in the separate
[`plugins-example-tiktools`](https://github.com/RemakeLive/remakelive-studio-plugins)
repository. The app and its CI work without it. Twitch uses the
[standalone LIVE provider](providers/README.md).

Development startup stages examples only on request. Set
`TIKTOOLS_PLUGINS_REPO=../plugins-example-tiktools` for a catalog checkout
and optionally `TIKTOOLS_DEV_PLUGINS_ONLY=<id>` for a single package.
Run the following checks manually with that checkout available.

```sh
bun x --no-install vitest run --config vitest.catalog.config.ts
bun scripts/dev/test-plugin-frame.ts
```

[Twitch](https://github.com/RemakeLive/remakelive-studio-provider-twitch) and
[TikTok](https://github.com/RemakeLive/remakelive-studio-provider-tiktok) use the same
[LIVE provider SDK](https://github.com/RemakeLive/remakelive-studio-provider-sdk).
Choose the platforms to ship with [the bundle settings](providers/README.md).

## License

[MIT](LICENSE)
