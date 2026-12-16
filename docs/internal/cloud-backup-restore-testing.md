# Local Cloud backup and restore smoke test

Use a disposable backend database and a test account. This drill does not
deploy Railway or Oracle and must never target production.

## Start RemakeBackend

Follow the [backend quickstart](https://github.com/nglmercer/RemakeBackend#quickstart-local-development)
in your RemakeBackend checkout. Use the local Docker PostgreSQL service and
set both `BIND_ADDR=127.0.0.1:3000` and
`APP_ORIGIN=http://127.0.0.1:3000` in the local environment. Leave optional
object storage unset for this drill. Run migrations before starting the API.

```sh
curl --fail http://127.0.0.1:3000/health/ready
```

## Start an isolated desktop

From the TikTools-app checkout, after following the
[setup guide](../content/en/developer/setup.md):

```sh
export TIKTOOLS_HOME="$(mktemp -d)"
export TIKTOOLS_IPC_NAME="cloud-backup-test-$$"
export TIKTOOLS_CLOUD_ORIGIN=local
printf 'export TIKTOOLS_HOME=%s TIKTOOLS_IPC_NAME=%s\n' "$TIKTOOLS_HOME" "$TIKTOOLS_IPC_NAME"
bun run start
```

Sign in through **Settings → Account** using a disposable account on the
local backend. A debug host accepts the runtime override; a normal release
does not. Always verify the browser uses `127.0.0.1:3000` before signing in.
Any direct browser-style requests must match `APP_ORIGIN` in their Origin
header.

## Verify the round trip

1. Create a small, identifiable test record, then save a backup from
   **Settings → Account → Backup and restore → In the cloud**. Confirm the
   backup appears with its date and size.
2. Export a JSON copy via **On this PC** and change the test record.
3. Preview and restore the saved Cloud backup. Confirm the preview did not
   change the record and the restore recovered the original value.
4. Repeat the preview and restore with the exported JSON. Verify only
   eligible account data returned: no passwords, session tokens, TikTok
   cookies, local feed history or plugin binaries.

For scriptable export and preview, copy the printed export line into a second
shell in the same checkout to set both `TIKTOOLS_HOME` and `TIKTOOLS_IPC_NAME`.
Do not proceed if either value is missing. Confirm `cloud status` shows the
disposable session before exporting or restoring:

```sh
bun run tiktools cloud status
export_file="$(mktemp)"
bun run tiktools cloud backup create --out "$export_file"
bun run tiktools cloud backup preview "$export_file"
# Only on the disposable account, after checking the preview:
bun run tiktools cloud backup restore "$export_file" --yes
```

A hosted proxy test is separate: run the same round trip against staging with
a synthetic backup larger than 260 KiB; readiness alone does not exercise
request-body limits or authentication.
