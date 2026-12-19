import { NextRequest, NextResponse } from "next/server";
import { guard } from "@/lib/admin";
import { db } from "@/lib/db";
import { findPkg } from "@/lib/topup";

export const runtime = "nodejs";

/* ═══ v9.32 — รายงานรายได้รายเดือน (แดชบอร์ดแอดมิน) ═══
   GET /api/admin/revenue
   → { months, daily30, totals, tops, pkgs, thisMonth, prevMonth, channels, ed }
   นับเฉพาะคำสั่งซื้อ status="approved" · จัดกลุ่มตามเดือนของ decidedAt ?? createdAt (ปฏิทินไทย +07)
   v9.33 — แยกช่องทางรายได้ QR PromptPay vs EasyDonate + สรุปบริจาคที่ซิงก์เข้ามา */

type Agg = { revenue: number; coins: number; n: number; buyers: Set<string> };

/* v9.32b — จัดกลุ่มตามปฏิทินไทย (Asia/Bangkok +07) ให้ตรงมุมมองผู้ดูแล — ไม่ใช่ UTC ของเซิร์ฟเวอร์ */
const TZ_MS = 7 * 3600_000;
function thDateKey(d: Date): string {
  return new Date(d.getTime() + TZ_MS).toISOString().slice(0, 10);
}
function monthKey(d: Date): string {
  return thDateKey(d).slice(0, 7);
}

export async function GET(req: NextRequest) {
  const g = await guard(req); if (g) return g;
  try {
    const rows = await db.coinOrder.findMany({
      where: { status: "approved" },
      orderBy: { id: "asc" },
      select: { id: true, cid: true, name: true, pkg: true, coins: true, priceThb: true, payVia: true, createdAt: true, decidedAt: true },
    });

    // ── จัดกลุ่มรายเดือน ──
    const byMonth = new Map<string, Agg>();
    for (const r of rows) {
      const k = monthKey(r.decidedAt ?? r.createdAt);
      let a = byMonth.get(k);
      if (!a) { a = { revenue: 0, coins: 0, n: 0, buyers: new Set() }; byMonth.set(k, a); }
      a.revenue += r.priceThb; a.coins += r.coins; a.n += 1; a.buyers.add(r.cid);
    }
    const months = [...byMonth.entries()]
      .sort((x, y) => (x[0] < y[0] ? -1 : 1))
      .map(([m, a]) => ({ m, revenue: a.revenue, coins: a.coins, n: a.n, buyers: a.buyers.size }));

    // ── รายวัน 30 วันล่าสุด (กราฟย่อ — ปฏิทินไทย) ──
    const todayTh = thDateKey(new Date());
    const [yy, mm, dd] = todayTh.split("-").map(Number);
    const base = Date.UTC(yy, mm - 1, dd - 29);
    const byDay = new Map<string, number>();
    for (const r of rows) {
      const k = thDateKey(r.decidedAt ?? r.createdAt);
      byDay.set(k, (byDay.get(k) || 0) + r.priceThb);
    }
    const daily30: { d: string; revenue: number }[] = [];
    for (let i = 0; i < 30; i++) {
      const k = new Date(base + i * 86400_000).toISOString().slice(0, 10);
      daily30.push({ d: k, revenue: byDay.get(k) || 0 });
    }

    // ── ผู้ซื้อสูงสุด ──
    const byCid = new Map<string, { name: string | null; revenue: number; coins: number; n: number }>();
    for (const r of rows) {
      const a = byCid.get(r.cid) || { name: r.name, revenue: 0, coins: 0, n: 0 };
      a.revenue += r.priceThb; a.coins += r.coins; a.n += 1;
      if (!a.name && r.name) a.name = r.name;
      byCid.set(r.cid, a);
    }
    const tops = [...byCid.entries()]
      .map(([cid, a]) => ({ cid, name: a.name, revenue: a.revenue, coins: a.coins, n: a.n }))
      .sort((x, y) => y.revenue - x.revenue)
      .slice(0, 8);

    // ── แยกตามแพ็กเกจ ──
    const byPkg = new Map<string, { n: number; revenue: number; coins: number }>();
    for (const r of rows) {
      const a = byPkg.get(r.pkg) || { n: 0, revenue: 0, coins: 0 };
      a.n += 1; a.revenue += r.priceThb; a.coins += r.coins;
      byPkg.set(r.pkg, a);
    }
    const pkgs = [...byPkg.entries()]
      .map(([pkg, a]) => ({ pkg, label: pkgLabel(pkg), revenue: a.revenue, coins: a.coins, n: a.n }))
      .sort((x, y) => y.revenue - x.revenue);

    const nowM = monthKey(new Date());
    const thisA = byMonth.get(nowM) || { revenue: 0, coins: 0, n: 0, buyers: new Set<string>() };
    const idx = months.findIndex(x => x.m === nowM);
    /* เดือนก่อน = ช่องก่อนหน้าเดือนนี้ · ถ้าเดือนนี้ยังไม่มีรายการเลย ใช้เดือนล่าสุดที่มีข้อมูลเป็นตัวเทียบ */
    const prevKey = idx > 0 ? months[idx - 1].m : (idx === -1 && months.length > 0 ? months[months.length - 1].m : null);
    const prevA = prevKey ? byMonth.get(prevKey) : null;

    /* ═══ v9.33 — แยกช่องทางรายได้ + สรุปบริจาค EasyDonate ═══ */
    const chQr = { n: 0, revenue: 0, coins: 0 };
    const chEd = { n: 0, revenue: 0, coins: 0 };
    const chByMonth = new Map<string, { qr: number; ed: number }>();
    for (const r of rows) {
      const t = r.payVia === "easydonate" ? chEd : chQr;
      t.n += 1; t.revenue += r.priceThb; t.coins += r.coins;
      const mk = monthKey(r.decidedAt ?? r.createdAt);
      const m = chByMonth.get(mk) || { qr: 0, ed: 0 };
      if (r.payVia === "easydonate") m.ed += r.priceThb; else m.qr += r.priceThb;
      chByMonth.set(mk, m);
    }
    const channels = {
      qr: chQr,
      easydonate: chEd,
      months: [...chByMonth.entries()].sort((x, y) => (x[0] < y[0] ? -1 : 1)).map(([m, v]) => ({ m, ...v })),
    };
    const [edCnt, edSum, edMatched] = await Promise.all([
      db.easyDonateDonation.count(),
      db.easyDonateDonation.aggregate({ _sum: { amount: true } }),
      db.easyDonateDonation.count({ where: { matchedOrderId: { not: null } } }),
    ]);
    const ed = {
      donations: edCnt,
      sum: edSum._sum.amount ?? 0,
      matched: edMatched,
      unmatched: edCnt - edMatched,
    };

    return NextResponse.json({
      months,
      daily30,
      totals: {
        revenue: rows.reduce((s, r) => s + r.priceThb, 0),
        coins: rows.reduce((s, r) => s + r.coins, 0),
        n: rows.length,
        buyers: byCid.size,
      },
      tops,
      pkgs,
      thisMonth: { m: nowM, revenue: thisA.revenue, coins: thisA.coins, n: thisA.n, buyers: thisA.buyers.size },
      prevMonth: prevA && prevKey ? { m: prevKey, revenue: prevA.revenue, coins: prevA.coins, n: prevA.n, buyers: prevA.buyers.size } : null,
      channels,
      ed,
    });
  } catch {
    return NextResponse.json({ error: "ผิดพลาด" }, { status: 400 });
  }
}

function pkgLabel(id: string): string {
  /* v9.34 — คำสั่งซื้อเลือกเหรียญเอง (pkg="custom") แสดงป้ายอ่านง่าย */
  if (id === "custom") return "เลือกเหรียญเอง";
  const p = findPkg(id);
  return p ? `🪙${p.coins.toLocaleString("th-TH")}${p.bonus ? " +" + p.bonus + "%" : ""} · ฿${p.thb}` : id;
}
