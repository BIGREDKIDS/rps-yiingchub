import { NextRequest, NextResponse } from "next/server";
import { guard, audit, clientIp } from "@/lib/admin";
import { db } from "@/lib/db";
import { TOPUP_PACKAGES } from "@/lib/topup";

export const runtime = "nodejs";

/* ═══ v9.23 — แดชบอร์ดแอดมิน: จัดการคำสั่งซื้อเหรียญ (ซื้อผ่าน QR PromptPay + สลิป) ═══
   GET  /api/admin/orders            → { stats, orders:[...] }  (สลิปไม่ยัดมา — ดึงแยกตาม id)
   GET  /api/admin/orders?slip=<id>  → { id, slip } (data URL สำหรับไลท์บ็อกซ์)
   POST /api/admin/orders {id, action:"approve"|"reject", note?}
        approve → สร้าง Grant ส่งเหรียญทันที (เกมได้รับ ≤45 วิ + toast) · reject → บันทึกเหตุผล
   ทุกการตัดสินใจเข้า AuditLog */

export async function GET(req: NextRequest) {
  const g = await guard(req); if (g) return g;
  try {
    const slipId = req.nextUrl.searchParams.get("slip");
    if (slipId) {
      const id = parseInt(slipId, 10);
      if (!Number.isFinite(id)) return NextResponse.json({ error: "id ไม่ถูกต้อง" }, { status: 400 });
      const row = await db.coinOrder.findUnique({ where: { id }, select: { id: true, slip: true } });
      if (!row || !row.slip) return NextResponse.json({ error: "ไม่พบสลิป" }, { status: 404 });
      return NextResponse.json({ id: row.id, slip: row.slip });
    }

    const since24 = new Date(Date.now() - 24 * 3600_000);
    const startToday = new Date(); startToday.setHours(0, 0, 0, 0);

    const [rows, pending, approvedAll, revAll, coinsAll, approvedToday, revToday, pendingOldest] = await Promise.all([
      db.coinOrder.findMany({
        orderBy: { id: "desc" }, take: 120,
        select: { id: true, cid: true, name: true, pkg: true, coins: true, priceThb: true, status: true, adminNote: true, payVia: true, createdAt: true, decidedAt: true, grantedAt: true },
      }),
      db.coinOrder.count({ where: { status: "pending" } }),
      db.coinOrder.count({ where: { status: "approved" } }),
      db.coinOrder.aggregate({ _sum: { priceThb: true }, where: { status: "approved" } }),
      db.coinOrder.aggregate({ _sum: { coins: true }, where: { status: "approved" } }),
      db.coinOrder.count({ where: { status: "approved", decidedAt: { gte: startToday } } }),
      db.coinOrder.aggregate({ _sum: { priceThb: true }, where: { status: "approved", decidedAt: { gte: startToday } } }),
      db.coinOrder.findFirst({ where: { status: "pending" }, orderBy: { id: "asc" }, select: { createdAt: true } }),
    ]);

    const stats = {
      pending,
      approvedAll,
      revenueAll: revAll._sum.priceThb || 0,
      coinsSold: coinsAll._sum.coins || 0,
      approvedToday,
      revenueToday: revToday._sum.priceThb || 0,
      oldestPending: pendingOldest ? pendingOldest.createdAt.toISOString() : null,
      pkgs: TOPUP_PACKAGES,
    };

    /* v9.29 — เวอร์ชันเชลล์ APK ของเครื่องที่สั่งซื้อ (boot beacon ล่าสุดของ cid นั้น)
       เครื่องเชลล์เก่ามักเป็นเจ้าของปัญหา "แนบสลิปไม่ได้" — แอดมินเห็นได้ทันที */
    const orderCids = Array.from(new Set(rows.map(r => r.cid)));
    const boots = orderCids.length ? await db.telemetryEvent.findMany({
      where: { t: "boot", cid: { in: orderCids } },
      orderBy: { createdAt: "desc" }, take: 800,
      select: { cid: true, c: true },
    }) : [];
    const shellMap = new Map<string, string | null>();
    for (const b of boots) {
      if (shellMap.has(b.cid)) continue;
      let sh: string | null = null;
      try { const c = b.c ? JSON.parse(b.c) : null; sh = c && typeof c.sh === "string" ? c.sh : null; } catch { sh = null; }
      shellMap.set(b.cid, sh);
    }

    return NextResponse.json({
      stats,
      orders: rows.map(r => ({
        ...r,
        shell: shellMap.get(r.cid) ?? null,
        createdAt: r.createdAt.toISOString(),
        decidedAt: r.decidedAt?.toISOString() || null,
        grantedAt: r.grantedAt?.toISOString() || null,
      })),
    });
  } catch {
    return NextResponse.json({ error: "ผิดพลาด" }, { status: 400 });
  }
}

export async function POST(req: NextRequest) {
  const g = await guard(req); if (g) return g;
  try {
    const b = (await req.json()) as { id?: unknown; action?: unknown; note?: unknown };
    const id = Math.floor(Number(b.id));
    const action = String(b.action ?? "");
    if (!Number.isFinite(id)) return NextResponse.json({ error: "id ไม่ถูกต้อง" }, { status: 400 });
    if (action !== "approve" && action !== "reject") return NextResponse.json({ error: "action ไม่ถูกต้อง" }, { status: 400 });

    const row = await db.coinOrder.findUnique({ where: { id } });
    if (!row) return NextResponse.json({ error: "ไม่พบคำสั่งซื้อ" }, { status: 404 });
    if (row.status !== "pending") return NextResponse.json({ error: "คำสั่งซื้อนี้ถูกตรวจแล้ว" }, { status: 409 });

    const note = String(b.note ?? "").slice(0, 160) || null;
    const ip = clientIp(req);

    if (action === "approve") {
      await db.$transaction([
        db.coinOrder.update({
          where: { id },
          data: { status: "approved", decidedAt: new Date(), grantedAt: new Date(), adminNote: note },
        }),
        db.grant.create({
          data: { cid: row.cid, amount: row.coins, note: `🧾 ซื้อเหรียญ ${row.coins} เหรียญ (สั่งซื้อ #${row.id})`, createdBy: `order:${row.id}` },
        }),
      ]);
      await audit("order.approve", `อนุมัติคำสั่งซื้อ #${row.id} · ${row.name || row.cid} · +${row.coins} เหรียญ (${row.priceThb} บาท)`, ip);
      return NextResponse.json({ ok: true, status: "approved" });
    }

    await db.coinOrder.update({
      where: { id },
      data: { status: "rejected", decidedAt: new Date(), adminNote: note },
    });
    await audit("order.reject", `ปฏิเสธคำสั่งซื้อ #${row.id} · ${row.name || row.cid}${note ? " · เหตุผล: " + note : ""}`, ip);
    return NextResponse.json({ ok: true, status: "rejected" });
  } catch {
    return NextResponse.json({ error: "ผิดพลาด" }, { status: 400 });
  }
}

/* ═══ v9.32 — ลบคำสั่งซื้อ/สลิป (ของแดชบอร์ดแอดมิน) ═══
   DELETE /api/admin/orders { id }
   ลบบันทึก CoinOrder + สลิปถาวร (ทุกสถานะ) · ทดสอบจริง/สลิปทดลองให้เก็บรายการสะอาด
   approved ที่ลบ = เหรียญที่ส่งไปแล้วไม่ถูกเรียกคืน แต่รายได้ในรายงานจะลดลงตาม · ทุกครั้งเข้า AuditLog */
export async function DELETE(req: NextRequest) {
  const g = await guard(req); if (g) return g;
  try {
    const b = (await req.json()) as { id?: unknown };
    const id = Math.floor(Number(b.id));
    if (!Number.isFinite(id)) return NextResponse.json({ error: "id ไม่ถูกต้อง" }, { status: 400 });
    const row = await db.coinOrder.findUnique({ where: { id } });
    if (!row) return NextResponse.json({ error: "ไม่พบคำสั่งซื้อ" }, { status: 404 });
    await db.coinOrder.delete({ where: { id } });
    await audit(
      "order.delete",
      `ลบคำสั่งซื้อ #${id} · ${row.name || row.cid} · ${row.coins} เหรียญ (${row.priceThb} บาท) · สถานะ ${row.status}`,
      clientIp(req)
    );
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "ผิดพลาด" }, { status: 400 });
  }
}
