---
title: "Use TikTools"
docId: "user.overview"
translationKey: "user.overview"
locale: "en"
audience: "user"
featureStatus: "available"
contentStatus: "reviewed"
sourceLocale: "en"
sourceRevision: "4c930fb75433509fc50dd5fd92807ad68feaade389d16082dc9edb554de4e493"
translationRevision: "4c930fb75433509fc50dd5fd92807ad68feaade389d16082dc9edb554de4e493"
order: 0
---

# Use TikTools {#use-tiktools}

TikTools connects a Windows or Linux desktop to a TikTok LIVE, displays its events, keeps viewer points and runs rules on your computer. The desktop interface and the optional headless host share the same Rust core. A Cloud account is separate from the TikTok connection.

## Choose your first task {#choose-your-first-task}

1. Check the [requirements](requirements.md) and [install a released binary](installation.md). You do not need Rust, Cargo or Bun to use the desktop release.
2. [Connect to a LIVE](first-live.md), starting without a TikTok cookie when the room permits guest access.
3. Use **Live feed** to inspect events. **Points** keeps viewer totals; **Analytics** shows statistics. **Automations** connects triggers to configured actions.
4. Install optional integrations from **Plugins**. External plugin packages are distributed separately from the application.
5. Use **Gateway → Widgets** to prepare a Browser Source for OBS. For live output, review **Overlays** (`tiktools.event-gateway`) in **Plugins**. Installation is optional. Skipping the recommendation leaves the application unchanged.

## Available and experimental features {#available-and-experimental-features}

The main navigation exposes Live feed, Points, Analytics, Connections, Automations, Plugins, Gateway and Settings. Rankings and competitions have a native engine and a direct route, but their management page is still hidden from normal navigation. Do not assume every prototype described in an older design document is a released feature.

Cloud plugin changes and reviewed Variables use explicit section controls. Automations currently compares against a local reference copy; that button does not publish profiles to Cloud. Collaboration transports and some installer handoffs remain experimental. A disabled control usually indicates a missing host capability or an unmet prerequisite.

## When something fails {#when-something-fails}

Open **Diagnostics**, keep the error source and request identifier, and record the installed app version. Avoid including cookies, invitation tokens or private variable values. Start with the error recovery in each guide, then use the support guides. The interactive demo uses fictional data and cannot establish whether your TikTok account, OBS or network works.

For source development, use the separate [developer documentation](../developer/index.md).
