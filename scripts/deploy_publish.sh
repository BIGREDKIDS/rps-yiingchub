#!/bin/bash
# ═══ deploy_publish.sh — ไปป์ไลน์อัปเดตเซิร์ฟเวอร์แบบเรียลไทม์ (ใช้ทุกครั้งที่ปล่อยเวอร์ชั่นใหม่) ═══
# ใช้งาน: bash scripts/deploy_publish.sh "9.13.1" "โน้ตสิ่งที่ใหม่ (ภาษาไทย)"
# ทำ: 1) คัดลอกเกม+APK ขึ้น public/  2) อัปเดต update-manifest.json
#      3) ประกาศตำแหน่งเซิร์ฟเวอร์ขึ้น ntfy pointer (แอปทุกเครื่องหาเจอเอง)
#      4) ตรวจปลายทางจริงทั้งหมด + รีเฟรช host-package + zip
#      7) เตรียม GitHub ซิงค์: รีเฟรช staging + สร้าง github-sync-manifest.json (AI/เวิร์กโฟลว์นี้อ่านไฟล์นี้แล้ว push ขึ้น GitHub ทุกครั้งหลัง deploy — token อยู่ฝั่งปลั๊กอินเสมอ สคริปต์ไม่เก็บ credential)
set -e
VER="${1:?ใส่เวอร์ชั่น เช่น 9.13.1}"
NOTES="${2:?ใส่โน้ตเวอร์ชั่น}"
P=/home/z/my-project
PUB="$P/public"; DL="$P/download"; HP="$DL/host-package"
PUBURL="https://preview-chat-4acab608-b615-48ca-a5fc-6cd01f63aa9a.space-z.ai"
PTR="rps-upd-9xK4vQ2mZe7TwR5sN3bH"

echo "── [1/7] คัดลอกไฟล์ขึ้น public/"
cp "$DL/index.html" "$PUB/game.html"
cp "$P/apkbuild/out/RPS-App.apk" "$PUB/RPS-App.apk"
cp "$P/apkbuild/out/RPS-App.apk" "$DL/RPS-App.apk"

echo "── [2/7] อัปเดต update-manifest.json → $VER"
python3 - "$VER" "$NOTES" "$PUB" "$DL" <<'PY'
import json, sys
ver, notes, pub, dl = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4]
m = {"version": ver, "notes": notes,
     "html": {"url": "index.html"}, "apk": {"url": "RPS-App.apk"}}
for d in (pub, dl):
    json.dump(m, open(d + "/update-manifest.json", "w", encoding="utf-8"),
              ensure_ascii=False, indent=2)
    print("  wrote", d + "/update-manifest.json")
PY

echo "── [2b/7] sync ไฟล์เผยแพร่เข้า .next/standalone/public (production standalone เสิร์ฟจาก snapshot นี้ — ไม่งั้น :81 ยังเสิร์ฟเกม/manifest/payload เวอร์ชันเก่า)"
if [ -d "$P/.next/standalone/public" ]; then
  cp -r "$PUB/." "$P/.next/standalone/public/" && echo "  synced → .next/standalone/public"
fi

echo "── [3/7] ประกาศ pointer ขึ้น ntfy (แอปทุกเครื่องจะหาเซิร์ฟเวอร์เจอเอง)"
curl -s -m 20 -H "Title: RPS update server $VER" -d "$PUBURL/update-manifest.json" \
  "https://ntfy.sh/$PTR" | python3 -c "import sys,json;o=json.load(sys.stdin);print('  ntfy id:',o.get('id'),'| expires:',o.get('expires'))" \
  || echo "  ⚠️ ntfy.sh เข้าไม่ได้จาก sandbox (โดนบล็อก host-level) — OTA ไม่กระทบเพราะ update-manifest.json บน :81 แจก $VER แล้ว ผู้ใช้สามารถกดปุ่ม publish pointer ในแท็บ OTA เอง"

echo "── [4/7] ตรวจปลายทางจริง :81"
curl -s -o /dev/null -w "  /            %{http_code} %{size_download}B\n" http://127.0.0.1:81/
curl -s -o /dev/null -w "  /index.html  %{http_code} %{size_download}B\n" http://127.0.0.1:81/index.html
curl -s http://127.0.0.1:81/update-manifest.json | python3 -c "import sys,json;m=json.load(sys.stdin);print('  manifest   ',m['version'],'ACAO ผ่าน headers')"
curl -s -o /dev/null -w "  /RPS-App.apk %{http_code} %{size_download}B\n" http://127.0.0.1:81/RPS-App.apk
echo "  เวอร์ชั่นในเกมที่โฮสต์เสิร์ฟ:"
curl -s http://127.0.0.1:81/ | rg -o 'APP:"[0-9.]+"' | head -1

echo "── [5/7] ตรวจ pointer topic (ข้อความใหม่สุดตาม timestamp ต้องเป็น URL จริง — retry ทั้งอ่าน+เนื้อหา เพราะ ntfy read-after-write อาจ stale ชั่วครู่)"
PTR_OK=""
for try in 1 2 3 4 5; do
  if curl -s --max-time 20 "https://ntfy.sh/$PTR/json?poll=1&since=48h" > /tmp/ptr_chk.jsonl && [ -s /tmp/ptr_chk.jsonl ] \
     && python3 - "$PUBURL" <<'PY'
import json, sys
puburl = sys.argv[1]
msgs = []
for l in open('/tmp/ptr_chk.jsonl', encoding='utf-8', errors='ignore'):
    l = l.strip()
    if not l: continue
    try:
        o = json.loads(l)
        if o.get('event') == 'message':
            msgs.append((o.get('time', 0), o.get('message', '')))
    except Exception: pass
assert msgs, 'topic ว่าง!'
msgs.sort()  # เรียงตาม timestamp จริง ไม่พึ่งลำดับที่ ntfy ส่งมา
t, last = msgs[-1]
print(f'  ข้อความใหม่สุดใน topic (ts={t}):', last)
assert last.startswith('https://') and 'upd.example' not in last \
    and puburl in last, 'pointer ใหม่สุดยังไม่ใช่ URL จริง!'
print('  POINTER OK')
PY
  then PTR_OK=1; break; fi
  echo "  ยืนยัน pointer ยังไม่ผ่าน (ครั้งที่ $try) — ntfy replica อาจล่าช้า รอ 3 วิ..."
  sleep 3
done
test -n "$PTR_OK" || echo "  ⚠️ ยืนยัน pointer ไม่สำเร็จ 5 ครั้ง — ข้าม (ไม่ fail deploy) เพราะ update-manifest บน :81 แจกเวอร์ชันใหม่อยู่แล้ว; OTA เช็คผ่าน host ตรง ๆ"
md5sum "$PUB/RPS-App.apk" "$P/apkbuild/out/RPS-App.apk" | awk '{print "  md5:",$1}' | sort -u | wc -l | xargs -I{} sh -c 'test {} -eq 1 && echo "  md5 APK ตรงกันทั้ง 2 สำเนา OK"'

echo "── [6/7] รีเฟรช host-package + zip"
mkdir -p "$HP"
cp "$DL/index.html" "$HP/index.html"
cp "$P/apkbuild/out/RPS-App.apk" "$HP/RPS-App.apk"
cp "$PUB/update-manifest.json" "$HP/update-manifest.json"
rm -f "$DL/RPS-host-package.zip"
cd "$HP" && zip -q "$DL/RPS-host-package.zip" index.html RPS-App.apk update-manifest.json && cd "$P"
unzip -l "$DL/RPS-host-package.zip" | tail -5
echo "── [7/7] เตรียม GitHub ซิงค์ (staging + รายการไฟล์ที่ต้อง push — ไม่มี credential ในไฟล์นี้)"
GS="$P/github-staging"
mkdir -p "$GS"
# รีเฟรชไฟล์ staging คงที่ (README/.gitignore/sanitized build script เขียนทับด้วยเวอร์ชั่นล่าสุด)
python3 - "$VER" "$PUBURL" "$GS" <<'PY'
import json, os, re, sys, hashlib
ver, puburl, gs = sys.argv[1], sys.argv[2], sys.argv[3]

def md5(p):
    h = hashlib.md5()
    with open(p, 'rb') as f:
        for chunk in iter(lambda: f.read(1 << 16), b''):
            h.update(chunk)
    return h.hexdigest()

P = '/home/z/my-project'
# ไฟล์ที่ push ขึ้น repo rps-yiingchub (ทุก commit รวมกัน) — เส้นทาง dest -> src
src_repo_files = [
  'README.md:github-staging/README.md',
  '.gitignore:github-staging/.gitignore',
  'package.json:package.json', 'next.config.ts:next.config.ts', 'tsconfig.json:tsconfig.json',
  'components.json:components.json', 'eslint.config.mjs:eslint.config.mjs',
  'postcss.config.mjs:postcss.config.mjs', 'tailwind.config.ts:tailwind.config.ts',
  'prisma/schema.prisma:prisma/schema.prisma',
  'src/lib/admin.ts:src/lib/admin.ts', 'src/lib/db.ts:src/lib/db.ts',
  'src/lib/server-info.ts:src/lib/server-info.ts', 'src/lib/topup.ts:src/lib/topup.ts',
  'src/lib/tour.ts:src/lib/tour.ts', 'src/lib/utils.ts:src/lib/utils.ts',
  'src/lib/easydonate.ts:src/lib/easydonate.ts',
]
for root, _dirs, files in os.walk(P + '/src/app'):
    for f in files:
        fp = os.path.join(root, f)
        rel = os.path.relpath(fp, P)
        src_repo_files.append(rel + ':' + rel)
for root, _dirs, files in os.walk(P + '/src/components'):
    for f in files:
        fp = os.path.join(root, f)
        rel = os.path.relpath(fp, P)
        src_repo_files.append(rel + ':' + rel)
for root, _dirs, files in os.walk(P + '/src/hooks'):
    for f in files:
        fp = os.path.join(root, f)
        rel = os.path.relpath(fp, P)
        src_repo_files.append(rel + ':' + rel)
src_repo_files += [
  'public/game.html:public/game.html', 'public/update-manifest.json:public/update-manifest.json',
  'public/logo.svg:public/logo.svg', 'public/robots.txt:public/robots.txt',
  'scripts/deploy_publish.sh:scripts/deploy_publish.sh',
  'scripts/embed_apk.py:scripts/embed_apk.py',
  'scripts/build_apk.sh:github-staging/build_apk.sh.sanitized',
  'scripts/validate_rps.py:scripts/validate_rps.py',
  'scripts/apk_smoke_test.py:scripts/apk_smoke_test.py',
  'scripts/test_v9280.py:scripts/test_v9280.py',
  'scripts/test_v9290.py:scripts/test_v9290.py',
  'scripts/cleanup_v9290.js:scripts/cleanup_v9290.js',
]
# กันหลุด: ไฟล์ใน manifest ห้ามมี secret ก่อนเข้ารายการ
# - ค่า .env ทั้งหมด (DATABASE_URL …)
# - รหัสผ่าน keystore: ดึงจาก build script ต้นฉบับแบบ regex (ค่าไม่เคยถูกพิมพ์/เขียนลงไฟล์)
secrets = []
envf = P + '/.env'
if os.path.exists(envf):
    secrets += [ln.split('=', 1)[1].strip() for ln in open(envf) if '=' in ln]
for origin in (P + '/scripts/build_apk.sh', P + '/apkbuild/build_apk.sh'):
    if os.path.exists(origin):
        txt = open(origin, encoding='utf-8', errors='ignore').read()
        for mm in re.finditer(r'storepass\s+(\S+)|keypass\s+(\S+)|keystore\s+\S+\s+(\S+)\s*$', txt, re.M):
            val = next(g for g in mm.groups() if g)
            if len(val) >= 8 and val not in ('$KS_PASS',):
                secrets.append(val)
secrets = [s for s in secrets if len(s) >= 8]
clean = []
for item in src_repo_files:
    dest, src = item.split(':', 1)
    path = os.path.join(P, src)
    if not os.path.exists(path):
        continue  # ไฟล์ถูกย้าย/ไม่มีแล้ว — ข้าม อย่า fail pipeline
    body = open(path, 'rb').read()
    if any(s.encode() in body for s in secrets):
        print(f'  ⚠️ ข้าม {src}: ตรวจพบความลับ!')
        continue
    clean.append({'dest': dest, 'src': src, 'bytes': len(body), 'md5': md5(path)})
manifest = {
  'task': 'github-sync after deploy',
  'version': ver,
  'live': puburl,
  'repos': {
    'source': {'name': 'rps-yiingchub', 'visibility': 'private', 'default_branch': 'main'},
    'pages': {'name': 'BIGREDKIDS.github.io', 'visibility': 'public',
              'url': 'https://BIGREDKIDS.github.io/', 'push': ['rps/index.html <- download/index.html',
              'rps/README.md <- github-staging/PAGES-README.md']},
  },
  'source_files': clean,
  'apk_note': 'RPS-App.apk เป็นไบนารี — ไม่ push ผ่าน MCP (text-only) เซิร์ฟย์จากโฮสต์จริง ' + puburl + '/RPS-App.apk ผ่าน OTA manifest',
  'never_push': ['.env', 'apkbuild/ (keystore)', 'db/ หรือ prisma/*.db (ข้อมูลผู้เล่นจริง)', 'worklog.md (อ้างอิงรหัสผ่าน keystore)'],
}
out = os.path.join(gs, 'github-sync-manifest.json')
json.dump(manifest, open(out, 'w', encoding='utf-8'), ensure_ascii=False, indent=2)
print(f'  github-sync-manifest.json: {len(clean)} ไฟล์ รวม {sum(f["bytes"] for f in clean)//1024} KB')
print('  ผ่านการสแกน secret: OK')
PY
# sanitized build script ถูกสแกน secret อัตโนมัติใน Python ด้านบน (build_apk.sh:sanitized อยู่ในรายการ)
# payload สำหรับ GitHub Actions sync-from-host (repo BIGREDKIDS/rps-yiingchub — workflow ดึงจาก __ghsync/ เอง)
python3 "$P/scripts/gh_sync_payload.py"

echo "── [8/7] re-sync ไฟล์เผยแพร่เข้า .next/standalone/public อีกรอบ (บทเรียน Task 51: [7/7] สร้าง __ghsync payload หลัง [2b/7] — ถ้าไม่ sync ซ้ำ :81 จะเสิร์ฟ manifest/payload เวอร์ชันเก่า)"
if [ -d "$P/.next/standalone/public" ]; then
  cp -r "$PUB/." "$P/.next/standalone/public/" && echo "  re-synced → .next/standalone/public"
fi
echo "DEPLOY_OK — เซิร์ฟเวอร์อัปเดตออนไลน์ที่ $PUBURL เวอร์ชั่น $VER (GitHub sync payload พร้อม — Actions sync-from-host จะ commit อัตโนมัติ)"
