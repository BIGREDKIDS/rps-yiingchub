#!/usr/bin/env python3
"""Copy built APK to download/ and embed it as base64 inside the game HTML.
Idempotent: replaces any existing embedded b64 (safe to re-run)."""
import base64, hashlib, re

APK = "/home/z/my-project/apkbuild/out/RPS-App.apk"
APK_OUT = "/home/z/my-project/download/RPS-App.apk"
HTML = "/home/z/my-project/download/index.html"

apk = open(APK, "rb").read()
b64 = base64.b64encode(apk).decode("ascii")

# sanity: APK must be a zip (PK\x03\x04)
assert apk[:4] == b"PK\x03\x04", "not a zip/apk!"
print(f"APK size: {len(apk)} bytes | b64: {len(b64)} chars | md5: {hashlib.md5(apk).hexdigest()}")

# 1) copy standalone APK for direct distribution
open(APK_OUT, "wb").write(apk)

# 2) embed into game HTML (replace whatever b64 is currently there)
html = open(HTML, encoding="utf-8").read()
html, n = re.subn(r'window\.__APK_B64__="[^"]*"',
                  f'window.__APK_B64__="{b64}"', html, count=1)
assert n == 1, "APK b64 placeholder not found in HTML!"
open(HTML, "w", encoding="utf-8").write(html)
print("EMBED_OK — game HTML now carries the APK for the install button")
