# RPS Yiingchub (เป่ายิ้งฉุบ) — Play here

This branch (`gh-pages`) hosts the **browser mirror** of the Thai
rock-paper-scissors game. Open `index.html` — the whole game (shop, lucky
wheel, daily calendar, rivals, PromptPay top-up UI) lives in that single file.

- **Official live server** (with admin dashboard + database + OTA):
  https://preview-chat-4acab608-b615-48ca-a5fc-6cd01f63aa9a.space-z.ai
- **Android APK**: binary, not hosted on GitHub — download from the official
  server above (`/RPS-App.apk`) or from the in-app Update page.
- **Source code**: see the `main` branch of this repo (Next.js host, Prisma
  DB, admin dashboard, release scripts).
- This mirror is refreshed automatically by the release pipeline
  (`scripts/deploy_publish.sh` stage 7/7) on every version bump.

Play online at the official server for coins/orders to work (the mirror is a
static snapshot — coin top-up and leaderboards need the live backend).
