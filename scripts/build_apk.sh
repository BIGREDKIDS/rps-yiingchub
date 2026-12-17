#!/bin/bash
# Build RPS-App.apk — WebView wrapper for the game (single-file HTML)
# Toolchain: ECJ (compile) + r8/D8 (dex) + aapt2 (manifest/resources) + apksig (sign)
set -e
B=/home/z/my-project/apkbuild
T=$B/tools
cd $B

echo "── [1/8] copy game HTML to assets (strip embedded APK b64 → no recursion) ──"
python3 - <<'EOF'
import re
html = open("/home/z/my-project/download/index.html", encoding="utf-8").read()
html, n = re.subn(r'window\.__APK_B64__="[^"]*"', 'window.__APK_B64__=""', html, count=1)
open("/home/z/my-project/apkbuild/assets/index.html", "w", encoding="utf-8").write(html)
print(f"assets/index.html ready (b64 stripped: {n}, {len(html)//1024} KB)")
EOF

echo "── [2/8] launcher icons ──"
python3 /home/z/my-project/scripts/gen_icons.py

echo "── [3/8] ECJ compile ──"
rm -rf classes; mkdir -p classes
java -jar $T/ecj.jar -source 8 -target 8 -encoding UTF-8 -nowarn -cp $T/android.jar -d classes \
  $B/src/app/rps/game/MainActivity.java $B/src/app/rps/game/UpdProvider.java 2>&1 | grep -v "^$" || true
java -jar $T/ecj.jar -source 8 -target 8 -encoding UTF-8 -nowarn -cp $T/apksig.jar -d classes $B/src/Sign.java 2>&1 | grep -v "^$" || true
ls classes/app/rps/game/ classes/*.class 2>/dev/null

echo "── [4/8] D8 dex (ALL game classes incl. inner classes) ──"
rm -f out/classes.dex
java -cp $T/r8.jar com.android.tools.r8.D8 --release --lib $T/android.jar --min-api 21 \
  --output out/ classes/app/rps/game/*.class 2>&1 | tail -5
ls -la out/classes.dex

echo "── [5/8] aapt2 compile+link ──"
$T/aapt2 compile --dir $B/res -o out/res.zip
$T/aapt2 link -o out/base.apk -I $T/android.jar --manifest $B/AndroidManifest.xml out/res.zip

echo "── [6/8] add dex + assets ──"
python3 - <<'EOF'
import zipfile
z = zipfile.ZipFile("/home/z/my-project/apkbuild/out/base.apk", "a", zipfile.ZIP_DEFLATED)
z.write("/home/z/my-project/apkbuild/out/classes.dex", "classes.dex")
z.write("/home/z/my-project/apkbuild/assets/index.html", "assets/index.html")
z.close()
print("zip add OK")
EOF

echo "── [7/8] keystore + sign ──"
if [ ! -f $B/rps.keystore ]; then
  keytool -genkeypair -keystore $B/rps.keystore -storetype PKCS12 -alias rps \
    -keyalg RSA -keysize 2048 -validity 10000 -storepass $KS_PASS -keypass $KS_PASS \
    -dname "CN=RPS App,O=RPS,L=Bangkok,C=TH" 2>&1 | tail -1
fi
java -cp $T/apksig.jar:classes Sign sign out/base.apk out/RPS-App.apk $B/rps.keystore $KS_PASS

echo "── [8/8] verify ──"
java -cp $T/apksig.jar:classes Sign verify out/RPS-App.apk
$T/aapt2 dump badging out/RPS-App.apk | head -8
ls -la out/RPS-App.apk

echo "── [9/9] dex + Thai string sanity check ──"
python3 - <<'EOF'
import glob, os, zipfile
classes = sorted(os.path.basename(p) for p in glob.glob(
    "/home/z/my-project/apkbuild/classes/app/rps/game/*.class"))
z = zipfile.ZipFile("/home/z/my-project/apkbuild/out/RPS-App.apk")
dex = z.read("classes.dex")
names = [c[:-6] for c in classes]  # strip .class
missing = [n for n in names if n.encode() not in dex]
assert not missing, f"classes missing from dex: {missing}"
thai = "\u0e01\u0e14\u0e1b\u0e38\u0e48\u0e21\u0e01\u0e25\u0e31\u0e1a\u0e2d\u0e35\u0e01\u0e04\u0e23\u0e31\u0e49\u0e07\u0e40\u0e1e\u0e37\u0e48\u0e2d\u0e2d\u0e2d\u0e01".encode("utf-8")
assert thai in dex, "Thai string not found in dex (encoding broken?)"
print("dex classes OK:", names)
print("thai strings OK (UTF-8 inside dex)")
EOF
echo "BUILD_OK"
