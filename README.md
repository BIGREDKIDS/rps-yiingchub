# RPS Yiingchub (เป่ายิ้งฉุบ) — Thai Rock-Paper-Scissors Game

Single-file Thai rock-paper-scissors game (`game.html`) + Android WebView shell APK + Next.js host
(admin dashboard, Prisma DB, PromptPay coin shop, lucky-wheel, online OTA pointer updates).

**Live**: https://preview-chat-4acab608-b615-48ca-a5fc-6cd01f63aa9a.space-z.ai
**Latest release**: v9.29.0 / versionCode 32 (see `worklog` tasks 33-41 for release history)
**GitHub mirror**: https://github.com/BIGREDKIDS/rps-yiingchub · Pages: https://bigredkids.github.io/rps-yiingchub/

## Structure

| Path | Purpose |
| --- | --- |
| `download/index.html` | Full game, single file (`APP:"9.29.0"`) — synced 1:1 to `public/game.html` |
| `public/game.html` | Served at `/` via `next.config.ts` rewrite |
| `src/app/admin/page.tsx` | Admin dashboard (players, grants, wheel % editor, coin orders + slip review, telemetry, OTA) |
| `src/app/api/*` | config / track / order / tour / admin auth & slip endpoints (ADMIN_SESSION cookie) |
| `prisma/schema.prisma` | Player, TelemetryEvent, Grant, Setting, Tour, AuditLog, AdminSession, CoinOrder |
| `scripts/deploy_publish.sh` | 7-stage release (publish URL, ntfy pointer OTA, external checks, GitHub sync) |
| `scripts/embed_apk.py` | Embed built APK (base64) into the game file |
| `scripts/build_apk.sh` | Android shell build (ECJ+D8+aapt2+sign) — keystore password read from `$KS_PASS` |
| `apkbuild/` | Keystore + build artifacts (NOT committed — secrets) |

## Key mechanisms

- **OTA pointer**: manifest {version, notes, html, apk} announced on ntfy.sh topic; every installed
  app (even old shells) self-locates the server and updates its embedded HTML.
- **Coin shop**: PromptPay QR display -> player attaches payment slip (native `SlipPick` bridge or
  WebView file chooser) -> admin approves/rejects with reason -> player gets toast.
- **QR save**: `QRSave` bridge saves QR into Android gallery `Pictures/RPS` (MediaStore, API>=29 no
  permission needed); web path uses `a[download]` + DownloadListener.
- **Old-shell guard**: game detects "in app but no bridge" and walks the user through installing the
  new APK (telemetry `shell_old` + `sh` badge in admin).

## GitHub auto-hosting

Every release re-generates `public/__ghsync/manifest.json` (107 source files + gh-pages mirror,
md5-stamped). The repo's `.github/workflows/sync-from-host.yml` pulls that manifest, verifies each
file's md5, commits the source tree to `main`, commits the playable game mirror to `gh-pages`, and
deploys it to GitHub Pages (`actions/configure-pages` enablement + `actions/deploy-pages`).
Triggers: push to `main`, manual dispatch, and a 15-minute schedule — a release published on the
host lands here automatically. Sync commits carry `[skip ci]`; a `sync-from-host` concurrency
group prevents overlapping runs.

One-time setup: copy `docs/sync-from-host.workflow.yml` to `.github/workflows/sync-from-host.yml`
(GitHub web UI: Add file → Create new file → paste → commit). That first commit starts the full
sync and turns Pages on. After that, publishing on the host keeps this repo and the Pages URL
updated on their own.

## Deployment

```bash
# 1. bump APP:"x.y.z" in download/index.html, sync to public/game.html
# 2. bump AndroidManifest versionCode/versionName, bash scripts/build_apk.sh (KS_PASS env)
# 3. python3 scripts/embed_apk.py && bash scripts/deploy_publish.sh
```

> Secrets (.env, keystore, admin hash) are intentionally excluded from this repository.
