---
title: "Prepare overlays for OBS"
docId: "user.overlays.index"
translationKey: "user.overlays.index"
locale: "en"
audience: "user"
featureStatus: "available"
contentStatus: "reviewed"
sourceLocale: "en"
sourceRevision: "8d5a73f7a56225de3e5f7716c696cefdef8eceaeecc99cb71f2d43d601850ad2"
translationRevision: "8d5a73f7a56225de3e5f7716c696cefdef8eceaeecc99cb71f2d43d601850ad2"
order: 10
---

# Prepare overlays for OBS {#prepare-overlays-for-obs}

## Goal and prerequisites {#goal-and-prerequisites}

For OBS, review **Overlays** (`tiktools.event-gateway`) in **Plugins**. Installation is optional. Skipping the recommendation leaves the application unchanged.

## Design and preview {#design-and-preview}

Open **Gateway → Widgets** in the desktop app. The built-in editor previews templates without scripts locally, even without Event Gateway. Scripted previews and live OBS output require the plugin to be running.

## Back up to the Cloud {#use-the-cloud-library}

Use **Back up to cloud** in the desktop editor if your account supports it. Keep the original document until you verify the backup.

## Expected result and status {#expected-result-and-status}

The desktop editor remains available. The public demo does not include the editor.

## Recovery {#recovery}

If live output is missing, check **Gateway → Integrations** and confirm that Event Gateway is running. Keep your existing OBS URLs.

## Operational details {#operational-details}

Document links use `/widgets/cloud-overlay/#doc=<id>`. Legacy links can contain credentials. Keep them private.
