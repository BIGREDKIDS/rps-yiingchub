#!/usr/bin/env python3
# test_v9290.py (bumped from v9280) — "ปุ่มแนบสลิป/บันทึก QR ไม่ทำงานบนเครื่องผู้ใช้" v9.29.0
# ราก: OTA อัปเดตได้แค่ HTML — เครื่องผู้ใช้วิ่ง dex เก่า (ไม่มี SlipPick/QRSave/DownloadListener)
# แก้: เกมตรวจ "อยู่ในแอปแต่ไม่มี bridge" → UPD.needShell() พาไปติดตั้ง APK ใหม่
#      + boot beacon แนบ sh (เวอร์ชันเชลล์) + /api/track shell_old + คอลัมน์ c
#      + UPD.installApk harden + PWA.downloadApk data: URL + APK DownloadListener
import asyncio, json, subprocess, sys, hashlib, base64, re, requests
from playwright.async_api import async_playwright

BASE = "http://127.0.0.1:3000"
failures = []
TOKEN = ""
def chk(name, ok, extra=""):
    print(("PASS: " if ok else "FAIL: ") + name + ("" if ok else f"  ← {extra}"))
    if not ok: failures.append(name)
def hdr(): return {"Cookie": f"rps_admin={TOKEN}"}
def mint():
    global TOKEN
    if not TOKEN:
        TOKEN = subprocess.run(["node", "/home/z/my-project/scripts/mint_admin_session.js"],
                               capture_output=True, text=True).stdout.strip().splitlines()[-1].strip()
    return TOKEN

ANN_POLL = "var __an=0;var __at=setInterval(function(){var b=document.getElementById('rcAnnOk');if(b){b.click();clearInterval(__at)}if(++__an>2000)clearInterval(__at)},50)"
OLD_SHELL = "window.Upd={getInfo:function(){return JSON.stringify({apk:'9.14.0',code:16,ota:null})}}"
NEW_SLIP = "window.SlipPick={canPick:function(){return true},pickSlip:function(){window.__picked=true;return true}}"
NEW_QR = "window.QRSave={canSave:function(){return true},saveImage:function(d){window.__saved=d;return true}}"
MOCK_MAN = json.dumps({"version": "9.29.0", "notes": "mock",
                       "apk": {"url": "https://cdn.example.com/RPS-App-9.29.0.apk"}})

def db_c(t, cid):
    out = subprocess.run(["node", "-e",
        f"const {{PrismaClient}}=require('@prisma/client');const p=new PrismaClient();"
        f"(async()=>{{const e=await p.telemetryEvent.findFirst({{where:{{t:'{t}',cid:'{cid}'}},orderBy:{{id:'desc'}}}});"
        f"console.log(e?JSON.stringify({{c:e.c}}):'null');await p.$disconnect();}})()"],
        capture_output=True, text=True, cwd="/home/z/my-project")
    try:
        return json.loads(out.stdout.strip())["c"]
    except Exception:
        return f"ERR:{out.stdout[:60]}|{out.stderr[:60]}"

def part_a():
    print("\n── Part A: API — boot sh + shell_old + คอลัมน์ c ──")
    c = requests.get(f"{BASE}/api/config?cid=ctest9290&v=9.29.0", timeout=15).json()
    chk("A1 /api/config ok:true", c.get("ok") is True, json.dumps(c)[:100])
    r = requests.post(f"{BASE}/api/track", data=json.dumps(
        {"t": "boot", "cid": "ctest9290", "v": "9.29.0", "sh": "9.14.0"}),
        headers={"Content-Type": "text/plain"}, timeout=15)
    chk("A2 /api/track boot+sh → 204", r.status_code == 204, str(r.status_code))
    chk("A3 DB boot เก็บ c={sh}", json.loads(db_c("boot", "ctest9290")) == {"sh": "9.14.0"},
        str(db_c("boot", "ctest9290")))
    r2 = requests.post(f"{BASE}/api/track", data=json.dumps(
        {"t": "shell_old", "cid": "ctest9290", "v": "9.29.0", "f": "slip", "sh": "9.14.0"}),
        headers={"Content-Type": "text/plain"}, timeout=15)
    chk("A4 /api/track shell_old(slip) → 204", r2.status_code == 204, str(r2.status_code))
    chk("A5 DB shell_old เก็บ c={f,sh}", json.loads(db_c("shell_old", "ctest9290")) == {"f": "slip", "sh": "9.14.0"},
        str(db_c("shell_old", "ctest9290")))
    r3 = requests.post(f"{BASE}/api/track", data=json.dumps(
        {"t": "shell_old", "cid": "ctest9290", "v": "9.29.0", "f": "hack"}),
        headers={"Content-Type": "text/plain"}, timeout=15)
    chk("A6 shell_old f ผิด → 400", r3.status_code == 400, str(r3.status_code))
    r4 = requests.get(f"{BASE}/api/admin/wheel", timeout=15)
    chk("A7 admin ไม่ล็อกอิน → 401", r4.status_code == 401, str(r4.status_code))

async def part_b(b):
    print("\n── Part B: เบราว์เซอร์ (ไม่มี Upd) — เส้นทางเดิมต้องไม่ถูกทำลาย ──")
    errors = []
    ctx = await b.new_context(viewport={"width": 390, "height": 844}, locale="th-TH")
    await ctx.add_init_script(ANN_POLL)
    pg = await ctx.new_page()
    pg.on("pageerror", lambda e: errors.append(str(e)))
    await pg.goto(BASE, wait_until="networkidle")
    await pg.wait_for_timeout(2400)
    chk("B1 เกมบูต v9.29.0", await pg.evaluate("UPD.APP") == "9.29.0", await pg.evaluate("UPD.APP"))
    chk("B2 title 9.29.0", "9.29.0" in await pg.title(), await pg.title())
    chk("B3 ไม่มี Upd bridge → shellVer()=null", await pg.evaluate("UPD.shellVer()") is None)
    await pg.evaluate("TOPUP.open()")
    await pg.wait_for_timeout(300)
    fc_box = {}
    pg.once("filechooser", lambda fc: fc_box.setdefault("yes", True))
    await pg.evaluate("TOPUP.attach()")
    await pg.wait_for_timeout(700)
    chk("B4 เบราว์เซอร์: attach() → input.click() เปิด filechooser", bool(fc_box.get("yes")))
    async with pg.expect_download(timeout=6000) as dl:
        await pg.evaluate("TOPUP.saveQr()")
    d = await dl.value
    chk("B5 เบราว์เซอร์: saveQr() → ดาวน์โหลด promptpay-qr.jpg",
        d.suggested_filename == "promptpay-qr.jpg", d.suggested_filename)
    chk("B6 0 pageerror", not errors, "; ".join(errors[:2]))
    await ctx.close()

async def part_c(b):
    print("\n── Part C: เชลล์เก่า (Upd 9.14.0 ไม่มี installApk / ไม่มี SlipPick·QRSave) ──")
    errors, dialogs, tracks, popups = [], [], [], []
    ctx = await b.new_context(viewport={"width": 390, "height": 844}, locale="th-TH")
    await ctx.add_init_script(ANN_POLL)
    await ctx.add_init_script(OLD_SHELL)

    async def route_man(route):
        await route.fulfill(status=200, content_type="application/json", body=MOCK_MAN)
    await ctx.route("**/update-manifest.json", route_man)
    apk_reqs = []
    async def route_apk(route):
        apk_reqs.append(route.request.url)
        await route.fulfill(status=200, content_type="text/html", body="ok")
    await ctx.route("**/cdn.example.com/**", route_apk)
    async def route_track(route):
        body = route.request.post_data or ""
        try: tracks.append(json.loads(body))
        except Exception: tracks.append({"raw": body[:80]})
        await route.fulfill(status=204, body="")
    await ctx.route("**/api/track", route_track)
    ctx.on("page", lambda pp: popups.append(pp))

    pg = await ctx.new_page()
    pg.on("pageerror", lambda e: errors.append(str(e)))
    def on_dlg(d):
        dialogs.append(d.message)
        asyncio.ensure_future(d.dismiss())  # default: ปฏิเสธ
    pg.on("dialog", on_dlg)
    await pg.goto(BASE, wait_until="networkidle")
    await pg.wait_for_timeout(2600)
    chk("C1 shellVer() = 9.14.0 (เชลล์เก่า)", await pg.evaluate("UPD.shellVer()") == "9.14.0",
        str(await pg.evaluate("UPD.shellVer()")))
    await pg.evaluate("TOPUP.open()")
    await pg.wait_for_timeout(300)
    await pg.evaluate("TOPUP.attach()")
    await pg.wait_for_timeout(500)
    chk("C2 attach() เชลล์เก่า → confirm needShell (ไม่ใช่เงียบ)",
        any("อัปเดต" in m for m in dialogs), json.dumps(dialogs, ensure_ascii=False))
    chk("C3 telemetry shell_old ถูกส่ง (f=slip,sh=9.14.0)",
        any(x.get("t") == "shell_old" and x.get("f") == "slip" and x.get("sh") == "9.14.0" for x in tracks),
        json.dumps(tracks[-3:], ensure_ascii=False)[:220])
    # ยอมรับ confirm → needShell หา manifest → bridge ไม่มี installApk → เปิดเบราว์เซอร์ภายนอก
    popups.clear()
    dlg2 = []
    pg.remove_listener("dialog", on_dlg)
    def on_dlg2(d):
        dlg2.append(d.message)
        asyncio.ensure_future(d.accept())
    pg.on("dialog", on_dlg2)
    await pg.evaluate("TOPUP.attach()")
    await pg.wait_for_timeout(2500)
    chk("C4 ยอมรับ → เปิดลิงก์ APK ใหม่ (window.open เพราะ bridge ไม่มี installApk)",
        any(u == "https://cdn.example.com/RPS-App-9.29.0.apk" for u in apk_reqs), json.dumps(apk_reqs))
    # saveQr บนเชลล์เก่า → needShell("qr") + telemetry
    tracks.clear()
    dlg2.clear()
    await pg.evaluate("TOPUP.saveQr()")
    await pg.wait_for_timeout(800)
    chk("C5 saveQr() เชลล์เก่า → confirm + shell_old(f=qr)",
        any("อัปเดต" in m for m in dlg2) and any(x.get("t") == "shell_old" and x.get("f") == "qr" for x in tracks),
        json.dumps({"dlgs": dlg2, "tracks": tracks[-2:]}, ensure_ascii=False)[:220])
    chk("C6 0 pageerror", not errors, "; ".join(errors[:2]))
    await ctx.close()

async def part_c2(b):
    print("\n── Part C2: เชลล์เก่า + หา manifest ไม่เจอ → เปิดหน้า ⬆️ อัปเดต ──")
    errors = []
    ctx = await b.new_context(viewport={"width": 390, "height": 844}, locale="th-TH")
    await ctx.add_init_script(ANN_POLL)
    await ctx.add_init_script(OLD_SHELL)
    for pat in ("**/update-manifest.json", "**/ntfy.sh/**", "**/space-z.ai/**"):
        await ctx.route(pat, lambda r: asyncio.ensure_future(r.abort()))
    pg = await ctx.new_page()
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.on("dialog", lambda d: asyncio.ensure_future(d.accept()))
    await pg.goto(BASE, wait_until="domcontentloaded")
    await pg.wait_for_timeout(3000)
    await pg.evaluate("TOPUP.open();TOPUP.attach()")
    await pg.wait_for_timeout(4000)
    scr = await pg.evaluate("S.screen")
    chk("C2-1 หา manifest ไม่เจอ → พาไปหน้า ⬆️ อัปเดต", scr == "update", str(scr))
    chk("C2-2 0 pageerror", not errors, "; ".join(errors[:2]))
    await ctx.close()

async def part_d(b):
    print("\n── Part D: เชลล์ใหม่ (มี SlipPick/QRSave) — bridge ต้องเดินเหมือนเดิม ──")
    errors, tracks = [], []
    ctx = await b.new_context(viewport={"width": 390, "height": 844}, locale="th-TH")
    await ctx.add_init_script(ANN_POLL)
    await ctx.add_init_script(OLD_SHELL + ";" + NEW_SLIP + ";" + NEW_QR)
    async def route_track(route):
        body = route.request.post_data or ""
        try: tracks.append(json.loads(body))
        except Exception: tracks.append({"raw": body[:80]})
        await route.fulfill(status=204, body="")
    await ctx.route("**/api/track", route_track)
    pg = await ctx.new_page()
    pg.on("pageerror", lambda e: errors.append(str(e)))
    await pg.goto(BASE, wait_until="networkidle")
    await pg.wait_for_timeout(4200)  # รอ boot beacon (2500ms)
    await pg.evaluate("TOPUP.open()")
    await pg.wait_for_timeout(300)
    dl_box = {}
    pg.once("download", lambda d: dl_box.setdefault("yes", True))
    await pg.evaluate("TOPUP.attach()")
    await pg.wait_for_timeout(500)
    chk("D1 เชลล์ใหม่: attach() → SlipPick.pickSlip (ไม่ข้ามไป needShell)",
        await pg.evaluate("!!window.__picked"))
    await pg.evaluate("TOPUP.saveQr()")
    await pg.wait_for_timeout(500)
    saved = await pg.evaluate("(window.__saved||'').slice(0,30)")
    chk("D2 เชลล์ใหม่: saveQr() → QRSave.saveImage(data URL)",
        str(saved).startswith("data:image/jpeg;base64"), str(saved))
    chk("D3 ไม่ยิง a[download] เมื่อ bridge รับงาน", not dl_box.get("yes"))
    chk("D4 boot beacon แนบ sh=9.14.0",
        any(x.get("t") == "boot" and x.get("sh") == "9.14.0" for x in tracks),
        json.dumps([x for x in tracks if x.get("t") == "boot"], ensure_ascii=False)[:200])
    chk("D5 ไม่มี shell_old ถูกส่ง (bridge ครบ)",
        not any(x.get("t") == "shell_old" for x in tracks))
    chk("D6 0 pageerror", not errors, "; ".join(errors[:2]))
    await ctx.close()

def part_e():
    print("\n── Part E: APK v31 ──")
    man = open("/home/z/my-project/apkbuild/AndroidManifest.xml", encoding="utf-8").read()
    chk("E1 manifest versionCode 32 / 9.29.0 / singleTop",
        'versionCode="32"' in man and 'versionName="9.29.0"' in man
        and 'launchMode="singleTop"' in man)
    out = subprocess.run(["/home/z/my-project/apkbuild/tools/aapt2", "dump", "badging",
                          "/home/z/my-project/apkbuild/out/RPS-App.apk"], capture_output=True, text=True).stdout
    chk("E2 APK built versionCode 32 / 9.29.0",
        "versionCode='32'" in out and "versionName='9.29.0'" in out, out[:120])
    import zipfile
    dex = zipfile.ZipFile("/home/z/my-project/apkbuild/out/RPS-App.apk").read("classes.dex")
    ok_dex = all(t.encode() in dex for t in
                 ["saveDataDownload", "dlToDownloads", "saveDownloadFile", "DownloadListener", "rps-img"])
    chk("E3 dex มี DownloadListener + helpers ครบ", ok_dex)
    game_in_apk = zipfile.ZipFile("/home/z/my-project/apkbuild/out/RPS-App.apk").read("assets/index.html")
    g_local = open("/home/z/my-project/download/index.html", "rb").read()
    strip = lambda b: re.sub(rb'window\.__APK_B64__="[^"]*"', b'window.__APK_B64__=""', b)
    chk("E4 เกมใน APK ตรง game.html (strip b64)", hashlib.md5(strip(game_in_apk)).hexdigest()
        == hashlib.md5(strip(g_local)).hexdigest())
    m = re.search(rb'window\.__APK_B64__="([^"]*)"', g_local)
    apk_md5 = hashlib.md5(base64.b64decode(m.group(1))).hexdigest()
    real_md5 = hashlib.md5(open("/home/z/my-project/apkbuild/out/RPS-App.apk", "rb").read()).hexdigest()
    chk("E5 b64 ฝังใน HTML = APK v31 จริง", apk_md5 == real_md5, f"{apk_md5} vs {real_md5}")
    html_txt = g_local.decode("utf-8")
    chk("E6 i18n upd.needShell ครบ (en+th)",
        '"upd.needShell"' in html_txt and "อัปเดตแอปตอนนี้เลยไหม?" in html_txt)

async def main():
    part_a()
    mint()
    async with async_playwright() as p:
        b = await p.chromium.launch()
        await part_b(b)
        await part_c(b)
        await part_c2(b)
        await part_d(b)
        await b.close()
    part_e()
    print(f"\n{'='*46}\n{'❌ FAIL ' + str(len(failures)) + ': ' + ', '.join(failures) if failures else '✅ ALL PASS'} ({len(failures)} fail)")
    sys.exit(1 if failures else 0)

asyncio.run(main())
