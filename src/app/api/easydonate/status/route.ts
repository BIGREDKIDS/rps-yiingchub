import { NextRequest, NextResponse } from "next/server";
import { guard } from "@/lib/admin";
import { db } from "@/lib/db";
import {
  edConfigured, edKeyHint, edMe, edDonateUrl, edMeCached,
  runEasyDonateSync, edShouldAutoSync, ED_AUTO_GAP_MS,
} from "@/lib/easydonate";

export const runtime = "nodejs";

/* ═══ v9.33 — แดชบอร์ดแอดมิน: สถานะช่องทาง EasyDonate ═══
   GET /api/easydonate/status
   → { configured, connected, key, account, donateUrl, lastSync, lastError, totals, recent:[...] }
   เข้าแท็บใหม่ "EasyDonate" — เปิดครั้งแรกจะยิง /me + ดึงรายการบริจาคให้เอง (auto-sync ช่องว่าง ≥60 วิ) */

export async function GET(req: NextRequest) {
  const g = await guard(req); if (g) return g;
  try {
    if (!edConfigured()) {
      return NextResponse.json({
        configured: false,
        hint: "ตั้งค่า EASYDONATE_API_KEY ใน .env ก่อน (Dashboard → Developer → API Keys)",
      });
    }

    const me = await edMe();
    const cached = edMeCached();

    /* อัตโนมัติ: เปิดแท็บครั้งแรก (หรือเกินช่องว่าง auto) → ซิงก์เงียบ ๆ ไม่ให้ UI ค้าง */
    let sync: { ok: boolean; error?: string; fetched: number; inserted: number; matched: { orderId: number }[] } | null = null;
    if (edShouldAutoSync()) {
      try {
        const s = await runEasyDonateSync("auto", 2);
        sync = { ok: s.ok, error: s.error ?? null, fetched: s.fetched, inserted: s.inserted, matched: s.matched.length };
      } catch (e) {
        sync = { ok: false, error: e instanceof Error ? e.message : String(e), fetched: 0, inserted: 0, matched: [] };
      }
    }

    const [total, matchedN, sumAgg, matchedSumAgg, recent, pendEd] = await Promise.all([
      db.easyDonateDonation.count(),
      db.easyDonateDonation.count({ where: { matchedOrderId: { not: null } } }),
      db.easyDonateDonation.aggregate({ _sum: { amount: true } }),
      db.easyDonateDonation.aggregate({ _sum: { amount: true }, where: { matchedOrderId: { not: null } } }),
      db.easyDonateDonation.findMany({
        orderBy: [{ donatedAt: "desc" }, { id: "desc" }],
        take: 25,
        select: {
          id: true, extId: true, name: true, amount: true, currency: true,
          channel: true, message: true, donatedAt: true, syncedAt: true, matchedOrderId: true,
        },
      }),
      db.coinOrder.count({ where: { status: "pending", payVia: "easydonate" } }),
    ]);

    return NextResponse.json({
      configured: true,
      connected: !!me,
      key: edKeyHint(),
      account: me ? { id: me.id, username: me.username, displayName: me.displayName } : null,
      donateUrl: edDonateUrl(me),
      lastError: cached.error,
      autoGapMs: ED_AUTO_GAP_MS,
      sync,
      totals: {
        donations: total,
        sum: sumAgg._sum.amount ?? 0,
        matched: matchedN,
        matchedSum: matchedSumAgg._sum.amount ?? 0,
        unmatched: total - matchedN,
        pendingOrders: pendEd,
      },
      recent: recent.map(d => ({
        id: d.id,
        extId: d.extId,
        name: d.name,
        amount: d.amount,
        currency: d.currency,
        channel: d.channel,
        message: d.message,
        donatedAt: d.donatedAt ? d.donatedAt.toISOString() : null,
        syncedAt: d.syncedAt.toISOString(),
        matchedOrderId: d.matchedOrderId,
      })),
    });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "ผิดพลาด" }, { status: 400 });
  }
}
