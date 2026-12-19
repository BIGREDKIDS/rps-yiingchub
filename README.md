# RPS Yiingchub (เป่ายิ้งฉุบ) — Thai Rock-Paper-Scissors Game

Single-file Thai rock-paper-scissors game (`game.html`) + Android WebView shell APK + Next.js host
(admin dashboard, Prisma DB, PromptPay coin shop, lucky-wheel, online OTA pointer updates).

**Live host**: https://preview-chat-4acab608-b615-48ca-a5fc-6cd01f63aa9a.space-z.ai
**Latest release**: v9.32.0 / versionCode 35 — admin dashboard v5: player-trend chart on the overview
tab, realtime pending-slip alerts (10 s poll + sound + desktop notification + tab-title badge),
new monthly revenue report tab (monthly/daily charts, top buyers, per-package split, Thai calendar
+07), delete player and delete slip/order with confirmation dialogs + AuditLog. See `worklog`
tasks 33–48 for release history.
**GitHub mirror**: this repo · Pages: https://bigredkids.github.io/rps-yiingchub/

## Structure

| Path | Purpose |
| --- | --- |
| `download/index.html` | Full game, single file (`APP:"9.32.0"`) — synced 1:1 to `public/game.html` |
| `public/game.html` | Served at `/` via `next.config.ts` rewrite |
| `src/app/admin/page.tsx` | Admin dashboard v5 (overview trend chart, realtime slip alerts, revenue report,
  players/grants, wheel % editor, coin orders + slip review + delete, telemetry, OTA, to-do strip,
  pending badges, table search/filters) |
| `src/app/api/*` | config / track / order / tour / admin endpoints incl. `pending-count`, `revenue`,
  DELETE players/orders (ADMIN_SESSION cookie) |
| `prisma/schema.prisma` | Player, TelemetryEvent, Grant, Setting, Tour, AuditLog, AdminSession, CoinOrder |
| `scripts/deploy_publish.sh` | 7-stage release (publish URL, ntfy pointer OTA, external checks, GitHub sync) |
| `scripts/embed_apk.py` | Embed built APK (base64) into the game file |
| `scripts/build_apk.sh` | Android shell build (ECJ+D8+aapt2+sign) — keystore password read from `$KS_PASS` |
| `apkbuild/` | Keystore + build artifacts (NOT committed — secrets) |

## Key mechanisms

- **OTA pointer**: manifest {version, notes, html, apk} announced on ntfy.sh topic; every installed
  app (even old shells) self-locates the server and updates its embedded HTML.
- **Coin shop**: PromptPay QR display -> player attaches payment slip -> admin approves/rejects with
  reason (or deletes the slip record) -> player gets toast; approved orders feed the revenue report.
- **Realtime slip alerts**: dashboard polls `/api/admin/pending-count` every 10 s; a new pending slip
  plays a chime, shows a toast + desktop notification and refreshes the orders table; the browser
  tab title shows a `(N)` badge while slips await review.
- **Delete player**: removes profile + telemetry + undelivered grants for a device id (coin orders
  kept as financial records); every action lands in the audit log with a confirm dialog.

## GitHub auto-hosting

Every release re-generates `public/__ghsync/manifest.json` (109 source files + gh-pages mirror,
md5-stamped bundle). This repo's `.github/workflows/sync-from-host.yml` pulls that manifest, verifies
each file's md5, commits the source tree to `main`, commits the playable game mirror to
`gh-pages`, enables GitHub Pages (legacy build from gh-pages / root) via the REST API, and
verifies the live game URL. Triggers: push to `main`, manual dispatch, and a 15-minute schedule —
a release published on the host lands here automatically. Sync commits carry `[skip ci]`.

Game URL: https://bigredkids.github.io/rps-yiingchub/

## Deployment

```bash
# 1. bump APP:"x.y.z" in download/index.html, sync to public/game.html
# 2. bump AndroidManifest versionCode/versionName, bash scripts/build_apk.sh (KS_PASS env)
# 3. python3 scripts/embed_apk.py && bash scripts/deploy_publish.sh
```

> Secrets (.env, keystore, admin hash) are intentionally excluded from this repository.
