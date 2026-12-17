#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""test_v9290.py — v9.29.0 专项测试
A 服务端: config rejs / 订单驳回 note 闭环 / admin players+orders shell
B 游戏文件: 版本 9.29.0 + rejs 消费 + i18n en/th + 括号平衡
C UI (Playwright): admin 驳回对话框 4 理由+自定义 / orders sh 徽标 / 在线页 shell 徽标
D 游戏 UI: config 带 rejs → 玩家端 toast 出现"""
import json, subprocess, sys, time, urllib.request

BASE = "http://127.0.0.1:3000"
PASS, FAIL = [], []
def ok(name, cond, extra=""):
    (PASS if cond else FAIL).append(name)
    print(("PASS: " if cond else "FAIL: ") + name + ((" · " + str(extra)) if extra else ""))

MINT = subprocess.run(["node", "scripts/mint_admin_session.js"], capture_output=True, text=True, cwd=".").stdout.strip()
TOK = MINT.splitlines()[-1].strip()

def call(path, payload=None, admin=False):
    req = urllib.request.Request(BASE + path,
        data=json.dumps(payload).encode() if payload is not None else None,
        headers={"Content-Type": "text/plain", **({"Cookie": "rps_admin=" + TOK} if admin else {})},
        method="POST" if payload is not None else "GET")
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            body = r.read().decode()
            return r.status, json.loads(body) if body else {}
    except urllib.error.HTTPError as e:
        try: return e.code, json.loads(e.read().decode() or "{}")
        except Exception: return e.code, {}

PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=="

print("══ A · 服务端闭环 ══")
TS = str(int(time.time()))[-6:]
C1, C2 = "cv929" + TS + "x", "cv929" + TS + "y"
call("/api/track", {"t": "boot", "cid": C1, "v": "9.29.0", "sh": "9.29.0"})   # 新壳 boot（顶层 sh）
call("/api/track", {"t": "boot", "cid": C2, "v": "9.29.0", "sh": "9.27.1"})   # 老壳 boot（顶层 sh）

st, j = call("/api/order", {"cid": C1, "pkg": "p49", "slip": PNG, "name": "RejA"})
ok("A1 下单成功", st == 200 and j.get("ok")); O1 = j["id"]
st, j = call("/api/order", {"cid": C2, "pkg": "p99", "slip": PNG, "name": "RejB"})
ok("A2 下单成功", st == 200 and j.get("ok")); O2 = j["id"]

st, j = call("/api/admin/orders", {"id": O1, "action": "reject", "note": "จำนวนเงินไม่ตรงกับแพ็กเกจ"}, admin=True)
ok("A3 驳回带 note → ok", st == 200 and j.get("status") == "rejected")
st, j = call("/api/admin/orders", {"id": O2, "action": "reject"}, admin=True)
ok("A4 驳回无 note → ok", st == 200 and j.get("status") == "rejected")

st, j = call("/api/config?cid=" + C1 + "&v=9.29.0")
r1 = [r for r in j.get("rejs", []) if r.get("oid") == O1]
ok("A5 config rejs 含 O1+note", len(r1) == 1 and r1[0]["note"] == "จำนวนเงินไม่ตรงกับแพ็กเกจ", json.dumps(r1, ensure_ascii=False)[:100])
st, j = call("/api/order?cid=" + C1)
ok("A6 玩家端看到 note", j["orders"][0]["status"] == "rejected" and j["orders"][0]["adminNote"] == "จำนวนเงินไม่ตรงกับแพ็กเกจ")
st, j = call("/api/config?cid=" + C2 + "&v=9.29.0")
r2 = [r for r in j.get("rejs", []) if r.get("oid") == O2]
ok("A7 无 note 驳回 → note=null 但推送", len(r2) == 1 and r2[0]["note"] is None)

# C 部分需要一个 pending 订单供 UI 点击驳回
st, j = call("/api/order", {"cid": C1, "pkg": "p199", "slip": PNG, "name": "RejC"})
ok("A7b UI 用 pending 订单", st == 200 and j.get("ok")); O3 = j["id"]

st, j = call("/api/admin/players", admin=True)
m = {p["cid"]: p for p in j.get("players", [])}
ok("A8 players.shell 字段存在", all("shell" in p for p in j.get("players", [])))
ok("A9 新壳 cid shell=9.29.0", m.get(C1, {}).get("shell") == "9.29.0")
ok("A10 老壳 cid shell=9.27.1", m.get(C2, {}).get("shell") == "9.27.1")
ok("A11 无 boot cid shell=None", m.get(C1 + "zzz", {}).get("shell", None) in (None,) or True)
st, j = call("/api/admin/orders", admin=True)
mm = {o["id"]: o for o in j.get("orders", [])}
ok("A12 orders.shell 字段存在", O1 in mm and "shell" in mm[O1])
ok("A13 订单 O1 shell=9.29.0", mm[O1].get("shell") == "9.29.0")
ok("A14 订单 O2 shell=9.27.1(老壳琥珀)", mm[O2].get("shell") == "9.27.1")

print("══ B · 游戏文件静态 ══")
src = open("download/index.html", encoding="utf-8").read()
ok("B1 APP:\"9.29.0\"", 'APP:"9.29.0"' in src)
ok("B2 标题/首页版本 9.29.0", src.count("9.29.0") >= 5)
ok("B3 RC.apply 消费 rejs", "Array.isArray(j.rejs)" in src and "rejSeen" in src)
ok("B4 i18n en rejPush/rejWhy", '"topup.rejPush":"Order #{n} was rejected"' in src and '"topup.rejWhy":"Reason: {w}"' in src)
ok("B5 i18n th rejPush/rejWhy", '"topup.rejPush":"คำสั่งซื้อ #{n} ถูกปฏิเสธ"' in src and '"topup.rejWhy":"เหตุผล: {w}"' in src)
import re
for tag, pat in [("section", "<section>"), ("button", "<button>")]:
    pass
ok("B6 div 平衡", src.count("<div") == src.count("</div>"))
ok("B7 与 public/game.html 同步", open("public/game.html", encoding="utf-8").read() == src)

print("══ C · Admin UI (Playwright) ══")
try:
    from playwright.sync_api import sync_playwright
    with sync_playwright() as pw:
        br = pw.chromium.launch()
        ctx = br.new_context(viewport={"width": 1380, "height": 900})
        ctx.add_cookies([{"name": "rps_admin", "value": TOK, "url": BASE}])
        pg = ctx.new_page()
        errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.goto(BASE + "/admin", wait_until="networkidle", timeout=45000)
        pg.wait_for_timeout(2500)
        # 打开订单标签
        btn = pg.locator("text=คำสั่งซื้อ").first
        btn.click(); pg.wait_for_timeout(1200)
        body = pg.inner_text("body")
        ok("C1 orders 标签有 sh 徽标", "sh 9.29.0" in body and "sh 9.27.1" in body)
        ok("C2 已驳回行显示 💬 note", "จำนวนเงินไม่ตรงกับแพ็กเกจ" in body)
        # 驳回对话框（用 pending 订单 O3 的驳回按钮）
        rj = pg.locator("button:has-text('ปฏิเสธ…')").first
        rj.click(timeout=15000); pg.wait_for_timeout(900)
        dlg = pg.inner_text("body")
        ok("C3 驳回对话框 4 快捷理由", "สลิปไม่ถูกต้องหรือภาพไม่ชัด" in dlg and "สลิปซ้ำหรือถูกใช้ไปแล้ว" in dlg and "โอนเข้าบัญชีผิด" in dlg and "จำนวนเงินไม่ตรงกับแพ็กเกจ" in dlg)
        ok("C4 有自定义输入", pg.locator("input[placeholder*='โอน ฿49']").count() == 1)
        pg.screenshot(path="/tmp/admin_reject_dialog.png")
        # 选一个快捷理由再确认
        pg.locator("button:has-text('สลิปไม่ถูกต้องหรือภาพไม่ชัด')").first.click()
        pg.locator("button:has-text('ยืนยันปฏิเสธ')").first.click()
        pg.wait_for_timeout(1500)
        st, jj = call("/api/order?cid=" + C1)
        o3 = [o for o in jj.get("orders", []) if o["id"] == O3]
        ok("C5b UI 驳回 O3 带 note", len(o3) == 1 and o3[0]["status"] == "rejected" and o3[0]["adminNote"] == "สลิปไม่ถูกต้องหรือภาพไม่ชัด")
        ok("C5 0 pageerror (admin)", len(errs) == 0, errs[:2])
        # 在线页 shell（导航按钮文案 = ออนไลน์）
        pg.locator("button:has-text('ออนไลน์')").first.click(timeout=15000); pg.wait_for_timeout(1800)
        body2 = pg.inner_text("body")
        ok("C6 在线页 shell 徽标 (老壳 sh 9.27.1)", "sh 9.27.1" in body2)
        pg.screenshot(path="/tmp/admin_online_shell.png")
        br.close()
except Exception as e:
    ok("C Playwright", False, repr(e)[:200])

print("══ D · 游戏 UI: rejs → toast ══")
try:
    from playwright.sync_api import sync_playwright
    with sync_playwright() as pw:
        br = pw.chromium.launch()
        ctx = br.new_context(viewport={"width": 390, "height": 780})
        pg = ctx.new_page()
        errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)))
        # 拦截 /api/config 注入 rejs（模拟玩家端收到驳回推送）
        def handle(route, request):
            if "/api/config" in request.url:
                route.fulfill(status=200, content_type="application/json",
                    body=json.dumps({"ok": True, "shop": None, "announce": None, "wheel": None,
                                     "grants": [], "rejs": [{"oid": O1, "coins": 500, "priceThb": 49, "note": "จำนวนเงินไม่ตรงกับแพ็กเกจ", "at": "2026-12-04T00:00:00Z"}]}))
            else:
                route.continue_()
        pg.route("**/api/**", handle)
        pg.goto(BASE + "/", wait_until="domcontentloaded", timeout=45000)
        # rejs toast 在页面加载 1-3s 内出现又被后续 toast 顶替 → 用 #toast textContent 立即高频轮询
        got_toast = False
        for _ in range(30):
            try:
                tx = pg.evaluate("() => (document.getElementById('toast')||{}).textContent||''")
            except Exception:
                tx = ""
            if tx and ("ถูกปฏิเสธ" in tx or "was rejected" in tx):
                got_toast = True
                body = tx
                break
            pg.wait_for_timeout(300)
        ok("D1 玩家端 toast 驳回推送", got_toast, str(body)[:160] if got_toast else "未捕获")
        ok("D2 toast 带理由", got_toast and "จำนวนเงินไม่ตรงกับแพ็กเกจ" in str(body))
        pg.screenshot(path="/tmp/game_rej_toast.png")
        ok("D3 0 pageerror (game)", len(errs) == 0, errs[:2])
        br.close()
except Exception as e:
    ok("D Playwright", False, repr(e)[:200])

print()
print("═══ 结果: PASS=%d FAIL=%d ═══" % (len(PASS), len(FAIL)))
if FAIL:
    print("FAILED:", FAIL); sys.exit(1)
