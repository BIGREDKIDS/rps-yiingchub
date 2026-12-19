import { NextRequest, NextResponse } from "next/server";
import { guard } from "@/lib/admin";
import {
  runEasyDonateSync, bindDonationToOrder,
  ED_MANUAL_GAP_MS, edConfigured,
} from "@/lib/easydonate";

export const runtime = "nodejs";

/* ═══ v9.33 — แดชบอร์ดแอดมิน: สั่งซิงก์/จับคู่ EasyDonate ═══
   POST /api/easydonate/sync  {}                     → ดึงรายการบริจาค + จับคู่ออเดอร์ทันที (throttle 15 วิ)
   POST /api/easydonate/sync  {bind:{donationId,orderId}} → ผูกบริจาคกับออเดอร์ด้วยมือ (approve + Grant)
   ทุกการจับคู่เข้า AuditLog (easydonate.auto_approve / easydonate.bind) */

let lastManual = 0;

export async function POST(req: NextRequest) {
  const g = await guard(req); if (g) return g;
  try {
    if (!edConfigured()) return NextResponse.json({ error: "ยังไม่ตั้งค่า EasyDonate API key" }, { status: 400 });

    const b = (await req.json().catch(() => ({}))) as { bind?: { donationId?: unknown; orderId?: unknown } };

    if (b.bind) {
      const donationId = Math.floor(Number(b.bind.donationId));
      const orderId = Math.floor(Number(b.bind.orderId));
      if (!Number.isFinite(donationId) || !Number.isFinite(orderId))
        return NextResponse.json({ error: "ข้อมูลผูกไม่ถูกต้อง" }, { status: 400 });
      const r = await bindDonationToOrder(donationId, orderId);
      if (!r.ok) return NextResponse.json({ error: r.error }, { status: 409 });
      return NextResponse.json({ ok: true, bound: true });
    }

    const gap = Date.now() - lastManual;
    if (gap < ED_MANUAL_GAP_MS)
      return NextResponse.json({ error: `เพิ่งซิงก์ไปเมื่อ ${Math.ceil((ED_MANUAL_GAP_MS - gap) / 1000)} วินาทีก่อน ลองใหม่อีกครั้ง` }, { status: 429 });
    lastManual = Date.now();

    const res = await runEasyDonateSync("manual", 3);
    return NextResponse.json({
      ok: res.ok,
      error: res.error ?? null,
      fetched: res.fetched,
      inserted: res.inserted,
      matched: res.matched,
      pendingLeft: res.pendingLeft,
    });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "ผิดพลาด" }, { status: 400 });
  }
}
