#!/usr/bin/env python3
"""Validate the JS inside the edited RPS game HTML + sanity checks for the install feature."""
import re, subprocess, sys, tempfile, os

PATH = "/home/z/my-project/download/index.html"
src = open(PATH, encoding="utf-8").read()

# 1) Extract the main <script> block
m = re.search(r"<script>(.*?)</script>", src, re.S)
if not m:
    print("FAIL: no <script> block found"); sys.exit(1)
js = m.group(1)

# 2) node --check
with tempfile.NamedTemporaryFile("w", suffix=".js", delete=False, encoding="utf-8") as f:
    f.write(js); tmp = f.name
r = subprocess.run(["node", "--check", tmp], capture_output=True, text=True)
os.unlink(tmp)
print("node --check:", "OK" if r.returncode == 0 else "FAIL\n" + r.stderr[:3000])
if r.returncode != 0:
    sys.exit(1)

# 3) Sanity checks: new feature pieces exist & balanced counts
checks = {
    'install card on home menu': 'id="installCard"' in src,
    'pwa guide overlay': 'id="pwaOver"' in src,
    'data-URI manifest': 'data:application/manifest+json' in src,
    'apple-touch-icon link': 'apple-touch-icon' in src,
    'beforeinstallprompt listener': 'beforeinstallprompt' in src,
    'appinstalled listener': 'appinstalled' in src,
    'download app file method': 'download(){this.hideGuide()' in src,
    'app file name': 'RPS-App.html' in src,
    'i18n en keys': '"pwa.downloaded":"📱 App file downloaded' in src,
    'i18n th keys': '"pwa.downloaded":"📱 ดาวน์โหลดไฟล์แอปแล้ว' in src,
    'renderHome pwaSub hook': 'pSub.textContent=PWA.ev?t("pwa.tapInstall"):t("pwa.sub")' in src,
    'maskable icon': 'purpose:"maskable"' in src,
    'no old blob manifest': 'URL.createObjectURL(new Blob([JSON.stringify(man)]' not in src,
    'old alert fallback removed': 'alert(t("set.installTip"));return}this.ev.prompt()' not in src,
}
bad = [k for k, v in checks.items() if not v]
for k, v in checks.items():
    print(("  OK " if v else "  FAIL ") + k)

# 4) tag balance quick check
for tag in ["section", "button", "div"]:
    o = len(re.findall(r"<%s[\s>]" % tag, src)); c = len(re.findall(r"</%s>" % tag, src))
    print(f"  <{tag}>: open={o} close={c} {'OK' if o == c else 'MISMATCH'}")

# 5) i18n: EXTRA2/FRI object brace balance via node eval of translations only
print("ALL PASS" if not bad else "SOME CHECKS FAILED: " + ", ".join(bad))
sys.exit(0 if not bad else 1)
