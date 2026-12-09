# RPS Yiingchub (เป่ายิ้งฉุบ) — Thai Rock-Paper-Scissors Game

Single-file Thai rock-paper-scissors game (`game.html`) + Android WebView shell APK + Next.js host
(admin dashboard, Prisma DB, PromptPay coin shop, lucky-wheel, online OTA pointer updates).

**Live**: https://preview-chat-4acab608-b615-48ca-a5fc-6cd01f63aa9a.space-z.ai
**Latest release**: v9.29.0 / versionCode 32 (see `worklog` tasks 33-38 for release history)

## Structure

| Path | Purpose |
| --- | --- |
| `download/index.html` | Full game, single file (`APP:"9.29.0"`) — synced 1:1 to `public/game.html` |
| `public/game.html` | Served at `/` via `next.config.ts` rewrite |
| `src/app/admin/page.tsx` | Admin dashboard (players, grants, wheel % editor, coin orders + slip review, telemetry, OTA) |
| `src/app/api/*` | config / track / order / tour / admin auth & slip endpoints (ADMIN_SESSION cookie) |
| `prisma/schema.prisma` | Player, TelemetryEvent, Grant, Setting, Tour, AuditLog, AdminSession, CoinOrder |
| `scripts/deploy_publish.sh` | 6-stage release (publish URL, ntfy pointer OTA, external checks) + stage 7 GitHub sync payload |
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
- **GitHub auto-hosting**: this repo syncs itself from the official host. `deploy_publish.sh` stage
  7/7 regenerates `public/__ghsync/` on every release; the workflow `.github/workflows/sync-from-host.yml`
  pulls the manifest, verifies every file's md5, commits the source tree to `main` and the playable
  game mirror to `gh-pages`. Enable Pages once: Settings -> Pages -> Source: Deploy from branch ->
  `gh-pages` / root -> the game is then playable at the Pages URL.

## Deployment

```bash
# 1. bump APP:"x.y.z" in download/index.html, sync to public/game.html
# 2. bump AndroidManifest versionCode/versionName, bash scripts/build_apk.sh (KS_PASS env)
# 3. python3 scripts/embed_apk.py && bash scripts/deploy_publish.sh
#    (stage 7/7 rebuilds public/__ghsync/; push or dispatch the sync-from-host workflow)
```
