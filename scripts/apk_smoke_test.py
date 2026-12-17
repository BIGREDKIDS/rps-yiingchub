#!/usr/bin/env python3
"""Full smoke test of the APK-install flow: Android / iOS / in-APK / desktop."""
import asyncio, base64, hashlib, os, shutil, re
from playwright.async_api import async_playwright

SRC = "/home/z/my-project/download/index.html"
DL = "/tmp/rps_apk_dl"
TMP = "/tmp/rps_apk_test"

# expected APK md5 = md5 of the base64 actually embedded in the HTML (self-consistent)
_m = re.search(r'window\.__APK_B64__="([^"]*)"', open(SRC, encoding="utf-8").read())
assert _m and _m.group(1), "no APK b64 embedded in HTML!"
GOOD_MD5 = hashlib.md5(base64.b64decode(_m.group(1))).hexdigest()

UAS = {
    "android": "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36",
    "ios": "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1",
    "inapk": "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36 RPSApp/1.0",
}

async def main():
    shutil.rmtree(DL, ignore_errors=True); os.makedirs(DL)
    shutil.rmtree(TMP, ignore_errors=True); os.makedirs(TMP)
    shutil.copy(SRC, os.path.join(TMP, "index.html"))
    failures = []

    async with async_playwright() as p:
        browser = await p.chromium.launch()

        # ── A) Android UA: modal shows APK button, downloads correct APK ──
        page = await browser.new_page(user_agent=UAS["android"])
        errs = []
        page.on("pageerror", lambda e: errs.append(str(e)))
        await page.goto("file://" + os.path.join(TMP, "index.html"))
        await page.wait_for_timeout(1000)
        card_vis = await page.locator("#installCard").is_visible()
        await page.locator("#installCard").click()
        await page.wait_for_timeout(300)
        modal_on = await page.evaluate("document.getElementById('pwaOver').classList.contains('on')")
        apk_btn_vis = await page.evaluate("document.getElementById('pwaApkBtn').style.display !== 'none'")
        guide = await page.locator("#pwaGuideTx").inner_html()
        has_apk_hint = "APK" in guide
        async with page.expect_download(timeout=8000) as dl:
            await page.locator("#pwaApkBtn").click()
        d = await dl.value
        path = os.path.join(DL, d.suggested_filename)
        await d.save_as(path)
        md5 = hashlib.md5(open(path, "rb").read()).hexdigest()
        print(f"ANDROID: card={card_vis} modal={modal_on} apkBtn={apk_btn_vis} hint={has_apk_hint} "
              f"dl={d.suggested_filename} md5match={md5 == GOOD_MD5}")
        if not all([card_vis, modal_on, apk_btn_vis, has_apk_hint, md5 == GOOD_MD5]):
            failures.append("android flow")
        # Android HTML fallback button still works
        await page.evaluate("PWA.install()")
        await page.wait_for_timeout(200)
        async with page.expect_download(timeout=8000) as dl2:
            await page.locator("#pwaOver button.b-gd").click()
        d2 = await dl2.value
        print(f"ANDROID html-fallback dl: {d2.suggested_filename}")
        if d2.suggested_filename != "RPS-App.html":
            failures.append("android html fallback")
        # toast after apk download
        toast = await page.locator("#toast").text_content()
        print("ANDROID toast:", toast)
        await page.close()

        # ── B) iOS UA: APK button hidden, iOS steps shown ──
        page = await browser.new_page(user_agent=UAS["ios"])
        await page.goto("file://" + os.path.join(TMP, "index.html"))
        await page.wait_for_timeout(800)
        await page.locator("#installCard").click()
        await page.wait_for_timeout(300)
        apk_hidden = await page.evaluate("document.getElementById('pwaApkBtn').style.display === 'none'")
        guide = await page.locator("#pwaGuideTx").inner_html()
        ios_steps = "Safari" in guide
        print(f"IOS: apkBtnHidden={apk_hidden} iosSteps={ios_steps}")
        if not (apk_hidden and ios_steps):
            failures.append("ios flow")
        await page.close()

        # ── C) Inside the APK (UA contains RPSApp/): card + settings row hidden ──
        page = await browser.new_page(user_agent=UAS["inapk"])
        await page.goto("file://" + os.path.join(TMP, "index.html"))
        await page.wait_for_timeout(800)
        card_hidden = await page.evaluate("document.getElementById('installCard').style.display === 'none'")
        row_hidden = await page.evaluate("document.getElementById('setInstallRow').style.display === 'none'")
        print(f"IN-APK: installCardHidden={card_hidden} settingsRowHidden={row_hidden}")
        if not (card_hidden and row_hidden):
            failures.append("in-apk hiding")
        await page.close()

        # ── D) Desktop: modal + both buttons ──
        page = await browser.new_page()
        await page.goto("file://" + os.path.join(TMP, "index.html"))
        await page.wait_for_timeout(800)
        await page.locator("#installCard").click()
        await page.wait_for_timeout(300)
        apk_btn_vis = await page.evaluate("document.getElementById('pwaApkBtn').style.display !== 'none'")
        print(f"DESKTOP: apkBtnVisible={apk_btn_vis}")
        if not apk_btn_vis:
            failures.append("desktop apk btn")
        await page.close()

        await browser.close()

    js_errs = [e for e in errs if "favicon" not in e.lower() and "Fetch API" not in e]
    print("JS ERRORS (android page):", js_errs if js_errs else "none")
    if js_errs:
        failures.append("js errors")
    print("RESULT:", "ALL PASS ✅" if not failures else f"FAILURES: {failures}")

asyncio.run(main())
