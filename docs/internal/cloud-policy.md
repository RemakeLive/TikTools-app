# TikTools Cloud: free access and optional donations

This policy supersedes the former subscription proposal. It describes the
intended product and rollout, not new behavior on the deployed service.

## What users get

- All app features stay available without a paid tier. Local work does not
  require a Cloud account. Anyone who signs in gets the same Cloud features
  and the existing Free account quotas.
- Donations are optional. No checkout, subscriptions, paid feature gates, or
  recurring payment integration. A maintainer can thank donors with extra
  Cloud backup slots or total backup storage. Start with manual grants;
  single-use redemption codes are a separate follow-up.
  If added, codes must expire, be redeemed atomically by a signed-in account,
  and grant only the same audited backup allowances.
- Show current usage and effective limits in **Cloud storage**, not a product
  tier or an upgrade prompt. Keep local export available.

## Backend contract and migration

[`plans.rs`](https://github.com/nglmercer/RemakeBackend/blob/master/crates/cloud-api/src/plans.rs)
is the source of truth for quotas. The baseline includes 3 named backups and
16 MiB of aggregate backup storage. Keep those limits and all other Free
limits unchanged. Keep the independent per-backup size limit.

Keep `GET /api/v1/native/plan` and `cloud.plan.get` compatible during rollout.
Use server-side, audited, revocable grants; the client cannot grant quota.
Grant revocation must not delete existing backups or prevent downloading
them. If already over the storage quota, block new saves until back under it.
Do not promise every old manifest can be restored:
[restore currently checks asset and workspace record ceilings](https://github.com/nglmercer/RemakeBackend/blob/master/crates/cloud-api/src/backup.rs#L297-L375)
even on preview. Do not grant those two increases initially. Keep existing
manual overrides unchanged until there is an explicit, tested migration for
accounts above the Free limits.

## Work remaining

1. **Docs and labels** ([#184](https://github.com/RemakeLive/TikTools-app/issues/184)):
   retire the subscription proposal, move the local runbook, keep the
   historical archive intact, and describe current storage without an upgrade path.
2. **Backup grants:** test the unchanged Free baseline, grants, revocation,
   over-quota saves, continued download, restore within data caps, and
   backward compatibility. Treat shared contract versioning
   ([#171](https://github.com/RemakeLive/TikTools-app/issues/171)) as separate.
3. **Oracle ARM pilot:** verify the running Railway revision and database
   engine before cutover. Build ARM64 off the VM. Prove login and a synthetic
   backup larger than 260 KiB through HTTPS, preview, restore, and off-host
   recovery. Use a staging hostname and an isolated build. Release builds
   select their Cloud origin at build time; DNS alone will not move existing
   Railway clients. Track the wider environment inventory separately
   ([#190](https://github.com/RemakeLive/TikTools-app/issues/190)); do not mix in
   release signing ([#186](https://github.com/RemakeLive/TikTools-app/issues/186))
   or a database engine conversion.
