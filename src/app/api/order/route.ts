import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { findPkg, SLIP_MAX_CHARS, SLIP_PREFIX_RE } from "@/lib/topup";
import { edConfigured, edShouldAutoSync, edMarkSynced, runEasyDonateSync } from "@/lib/easydonate";

export const runtime = "nodejs";

/* ═══ v9.23 — ประตูสาธารณะของระบบซื้อเหรียญ ═══
   POST /api/order   { cid, pkg, slip, name?, payVia?: "easydonate" }  → สร้างคำสั่งซื้อ
     · payVia="qr" (ค่าเริ่ม) = จ่าย QR PromptPay + แนบสลิป → แอดมินตรวจ (v9.23)
     · payVia="easydonate" (v9.33) = ไม่ต้องแนบสลิป — จ่ายผ่านหน้าบริจาค EasyDonate
       เซิร์ฟเวอร์ซิงก์รายการบริจาค + จับคู่จำนวนเงิน = ราคาแพ็กเกจ → อนุมัติอัตโนมัติส่งเหรียญ
   GET  /api/order?cid=  → คำสั่งซื้อของฉัน (สถานะล่าสุด 20 รายการ — ไม่มีข้อมูลสลิป)
   CORS * (ไฟล์ APK รันจาก file://) · body text/plain (กัน preflight) · throttle 8/นาที/IP
   อนุมัติแล้วแอดมินจะสร้าง Grant → เกมได้เหรียญผ่าน heartbeat เดิม ≤45 วิ */

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

const CID_RE = /^[a-zA-Z0-9-]{4,24}$/;
const hits = new Map<string, number[]>();
const WINDOW_MS = 60_000;
const MAX_PER_MIN = 8;

function throttled(ip: string): boolean {
  const now = Date.now();
  const arr = (hits.get(ip) || []).filter(t => now - t < WINDOW_MS);
  arr.push(now);
  hits.set(ip, arr);
  if (hits.size > 5000) hits.clear();
  return arr.length > MAX_PER_MIN;
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS });
}

export async function GET(req: NextRequest) {
  try {
    const cid = req.nextUrl.searchParams.get("cid") || "";
    if (!CID_RE.test(cid)) return new NextResponse(null, { status: 400, headers: CORS });
    const rows = await db.coinOrder.findMany({
      where: { cid },
      orderBy: { id: "desc" },
      take: 20,
      select: { id: true, pkg: true, coins: true, priceThb: true, payVia: true, status: true, adminNote: true, createdAt: true, decidedAt: true },
    });
    /* v9.33 — เกมโพลสถานะคำสั่งซื้อทุก 12 วิ = จุดระบุดซิงก์ EasyDonate ฝั่งผู้เล่น
       (ถ้ามีออเดอร์ ED รอจับคู่ · ช่องว่าง ≥60 วิ · fire-and-forget ไม่หน่วงคำตอบ)
       ปิดวงจรได้แม้แอดมินไม่เปิดแดชบอร์ด: จ่ายแล้วเกมโพล → ซิงก์ → จับคู่ → เหรียญเข้า */
    if (edConfigured() && rows.some(r2 => r2.payVia === "easydonate" && r2.status === "pending") && edShouldAutoSync()) {
      edMarkSynced("auto");
      void runEasyDonateSync("auto", 2).catch(() => {});
    }
    return NextResponse.json(
      { ok: true, orders: rows.map(r => ({ ...r, createdAt: r.createdAt.toISOString(), decidedAt: r.decidedAt?.toISOString() || null })) },
      { headers: CORS },
    );
  } catch {
    return new NextResponse(null, { status: 400, headers: CORS });
  }
}

export async function POST(req: NextRequest) {
  try {
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
    if (throttled(ip)) return new NextResponse(null, { status: 429, headers: CORS });

    let b: { cid?: unknown; pkg?: unknown; slip?: unknown; name?: unknown; payVia?: unknown } = {};
    try {
      const raw = await req.text();
      b = raw ? JSON.parse(raw) : {};
    } catch {
      return NextResponse.json({ error: "รูปแบบข้อมูลไม่ถูกต้อง" }, { status: 400, headers: CORS });
    }

    const cid = String(b.cid ?? "");
    if (!CID_RE.test(cid)) return NextResponse.json({ error: "รหัสผู้เล่นไม่ถูกต้อง" }, { status: 400, headers: CORS });

    const pkg = findPkg(String(b.pkg ?? ""));
    if (!pkg) return NextResponse.json({ error: "ไม่พบแพ็กเกจนี้" }, { status: 400, headers: CORS });

    /* v9.33 — เลือกช่องทาง: easydonate (จ่ายผ่านหน้าบริจาค ไม่ต้องสลิป) | qr (QR PromptPay + สลิป เดิม) */
    const payVia = String(b.payVia ?? "qr") === "easydonate" ? "easydonate" : "qr";

    if (payVia === "easydonate") {
      if (!edConfigured()) return NextResponse.json({ error: "ช่องทาง EasyDonate ยังไม่เปิดใช้งาน กรุณาใช้ QR PromptPay" }, { status: 400, headers: CORS });
    } else {
      const slip = String(b.slip ?? "");
      if (!slip) return NextResponse.json({ error: "กรุณาแนบสลิปการโอนเงิน" }, { status: 400, headers: CORS });
      if (slip.length > SLIP_MAX_CHARS) return NextResponse.json({ error: "สลิปใหญ่เกินไป ลองใหม่อีกครั้ง" }, { status: 413, headers: CORS });
      if (!SLIP_PREFIX_RE.test(slip)) return NextResponse.json({ error: "สลิปต้องเป็นไฟล์รูปภาพ" }, { status: 400, headers: CORS });
    }

    // กันสแปม: cid ที่มีคำสั่งซื้อ "รอตรวจสอบ" ค้างเกิน 5 รายการ ไม่รับเพิ่ม
    const pending = await db.coinOrder.count({ where: { cid, status: "pending" } });
    if (pending >= 5) return NextResponse.json({ error: "มีคำสั่งซื้อรอตรวจสอบค้างมากเกินไป รอแอดมินตรวจก่อนนะ" }, { status: 429, headers: CORS });

    const name = String(b.name ?? "").slice(0, 24) || null;
    const row = await db.coinOrder.create({
      data: { cid, name, pkg: pkg.id, coins: pkg.coins, priceThb: pkg.thb, slip: payVia === "qr" ? String(b.slip) : null, payVia },
    });
    return NextResponse.json({ ok: true, id: row.id, coins: pkg.coins, priceThb: pkg.thb, payVia }, { headers: CORS });
  } catch {
    return NextResponse.json({ error: "ผิดพลาด" }, { status: 400, headers: CORS });
  }
}
