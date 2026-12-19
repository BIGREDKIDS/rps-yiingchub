# RPS Yiingchub (เป่ายิ้งฉุบ) — Thai Rock-Paper-Scissors Game

Single-file Thai rock-paper-scissors game (`game.html`) + Android WebView shell APK + Next.js host
(admin dashboard, Prisma DB, PromptPay QR + EasyDonate payments, lucky-wheel, online OTA pointer updates).

**Live**: https://preview-chat-4acab608-b615-48ca-a5fc-6cd01f63aa9a.space-z.ai
**Latest release**: v9.35.0 / versionCode 38 — custom coin amount (min 50) priced from real package
price points (piecewise-linear, entering a package's coin count charges exactly that package's price),
red + no price below minimum, one-tap EasyDonate payment (order + payment page open with amount and
player name auto-filled), realtime admin dashboard (see `worklog` tasks 41-52 for release history)
**GitHub mirror**: https://github.com/BIGREDKIDS/rps-yiingchub · Pages: https://bigredkids.github.io/rps-yiingchub/

## Structure

| Path | Purpose |
| --- | --- |
| `download/index.html` | Full game, single file (`APP:"9.35.0"`) — synced 1:1 to `public/game.html` |
| `public/game.html` | Served at `/` via `next.config.ts` rewrite |
| `src/app/admin/page.tsx` | Admin dashboard (players, grants, wheel % editor, coin orders + payment channel,
  EasyDonate sync tab, telemetry, OTA, realtime 6s refresh + LIVE badge, monthly revenue report) |
| `src/app/api/*` | config / track / order / tour / admin auth & slip endpoints (ADMIN_SESSION cookie) /
  easydonate status + sync (auto-match donations to pending orders) |
| `prisma/schema.prisma` | Player, TelemetryEvent, Grant, Setting, Tour, AuditLog, AdminSession, CoinOrder, EasyDonateDonation |
| `scripts/deploy_publish.sh` | 7-stage release (publish URL, ntfy pointer OTA, external checks, GitHub sync) |
| `scripts/embed_apk.py` | Embed built APK (base64) into the game file |
| `scripts/build_apk.sh` | Android shell build (ECJ+D8+aapt2+sign) — keystore password read from `$KS_PASS` |
| `apkbuild/` | Keystore + build artifacts (NOT committed — secrets) |

## Key mechanisms

- **OTA pointer**: manifest {version, notes, html, apk} announced on ntfy.sh topic; every installed
  app (even old shells) self-locates the server and updates its embedded HTML.
- **Payment**: two channels — (1) PromptPay QR -> player attaches slip -> admin approves;
  (2) EasyDonate (https://easydonate.app/balloon56) -> server syncs donations (60s throttle),
  auto-matches the paid amount against pending orders FIFO (guarded by conditional `updateMany`),
  approves automatically -> Grant -> coins arrive in ≤1 min. Custom amounts: player types any
  coin count ≥ 50; price is computed server-side from the real package price points.
- **QR save**: `QRSave` bridge saves QR into Android gallery `Pictures/RPS` (MediaStore, API>=29 no
  permission needed); web path uses `a[download]` + DownloadListener.
- **Old-shell guard**: game detects "in app but no bridge" and walks the user through installing the
  new APK (telemetry `shell_old` + `sh` badge in admin).

## GitHub auto-hosting

Every release re-generates `public/__ghsync/manifest.json` (112 source files + gh-pages mirror,
md5-stamped). This repo's `.github/workflows/sync-from-host.yml` pulls that manifest, verifies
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

> Secrets (.env, keystore, admin hash, EasyDonate API key) are intentionally excluded from this
> repository — the EasyDonate key lives in the host `.env` only.
