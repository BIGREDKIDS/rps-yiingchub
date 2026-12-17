import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

export const runtime = "nodejs";

/* ═══ เงียบ ๆ ปลอดภัย ๆ — รับ telemetry จากเกม (Task 25 + v9.19 grant_ack) ═══
   - ไม่มีข้อมูลส่วนตัว: cid สุ่มจาก localStorage, เวอร์ชัน, ชนิดเหตุการณ์, โหมด, ผลแมตช์
   - body เป็น text/plain (หลบ CORS preflight จาก file:// ใน APK)
   - throttle ต่อ cid ในหน่วยความจำ: ≤ 1 ครั้ง/8 วิ (เฉพาะ match) */

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

const lastHit = new Map<string, number>();
/* v9.21 — wheel_spin: กงล้อรายงานผลการหมุน (mode = free|paid, res = c<coins>|x<xp>)
   v9.28 — shell_old: เกมแจ้งว่าเชลล์ APK บนเครื่องเก่าเกินไป (แนบสลิป/บันทึก QR ใช้ไม่ได้) */
const ALLOWED_T = new Set(["boot", "match", "grant_ack", "wheel_spin", "shell_old"]);
const MODE_RE = /^[a-z0-9-]{0,16}$/;
const CID_RE = /^[a-zA-Z0-9-]{4,24}$/;
const V_RE = /^[0-9.]{1,16}$/;
const WHEEL_RES_RE = /^[cx][0-9]{1,6}$/;
/* v9.28 — c column: เก็บ payload เสริมแบบ JSON (boot {sh} · shell_old {f,sh}) */
const SH_RE = /^[0-9.]{1,16}$/;

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS });
}

export async function POST(req: NextRequest) {
  try {
    const raw = await req.text();
    if (raw.length > 300) return new NextResponse(null, { status: 413, headers: CORS });
    const b = JSON.parse(raw) as Record<string, unknown>;

    const cid = typeof b.cid === "string" ? b.cid : "";
    const v = typeof b.v === "string" ? b.v : "";
    const t = typeof b.t === "string" ? b.t : "";
    const mode = typeof b.mode === "string" ? b.mode.slice(0, 16) : null;
    const res = typeof b.res === "string" ? b.res.slice(0, 8) : null;

    if (!CID_RE.test(cid) || !V_RE.test(v) || !ALLOWED_T.has(t)) {
      return new NextResponse(null, { status: 400, headers: CORS });
    }
    if (t === "wheel_spin") {
      /* v9.21 — กงล้อ: mode ต้องเป็น free|paid, res เป็นรางวัล c100 / x30 */
      if (mode && !["free", "paid"].includes(mode)) return new NextResponse(null, { status: 400, headers: CORS });
      if (!res || !WHEEL_RES_RE.test(res)) return new NextResponse(null, { status: 400, headers: CORS });
      await db.telemetryEvent.create({ data: { cid, v, t, mode, res } });
      return new NextResponse(null, { status: 204, headers: CORS });
    }
    /* v9.28 — shell_old: f = ฟีเจอร์ที่ติง (slip|qr), sh = เวอร์ชันเชลล์ที่ติดตั้งจริง */
    if (t === "shell_old") {
      const f = b.f === "slip" || b.f === "qr" ? b.f : null;
      if (!f) return new NextResponse(null, { status: 400, headers: CORS });
      const sh = typeof b.sh === "string" && SH_RE.test(b.sh) ? b.sh : null;
      const c = JSON.stringify(sh ? { f, sh } : { f });
      await db.telemetryEvent.create({ data: { cid, v, t, c } });
      return new NextResponse(null, { status: 204, headers: CORS });
    }
    if (mode && !MODE_RE.test(mode)) return new NextResponse(null, { status: 400, headers: CORS });
    if (res && !["win", "lose", "draw"].includes(res)) return new NextResponse(null, { status: 400, headers: CORS });

    /* v9.19 — grant_ack: เกมยืนยันว่ารับเหรียญจากแอดมินแล้ว → ปิดจ็อบในตาราง Grant */
    if (t === "grant_ack") {
      const gid = typeof b.gid === "number" ? Math.floor(b.gid) : parseInt(String(b.gid ?? ""), 10);
      if (!Number.isFinite(gid) || gid <= 0) return new NextResponse(null, { status: 400, headers: CORS });
      await db.grant.updateMany({
        where: { id: gid, cid, deliveredAt: null },
        data: { deliveredAt: new Date() },
      });
      return new NextResponse(null, { status: 204, headers: CORS });
    }

    const now = Date.now();
    const prev = lastHit.get(cid) || 0;
    if (t === "match" && now - prev < 8000) return new NextResponse(null, { status: 429, headers: CORS });
    lastHit.set(cid, now);
    if (lastHit.size > 5000) lastHit.clear();

    /* v9.28 — boot ในแอปแนบ sh (เวอร์ชันเชลล์ APK ที่ติดตั้ง) → เก็บใน c วินิจฉัยเชลล์เก่าได้ */
    let c: string | null = null;
    if (t === "boot" && typeof b.sh === "string" && SH_RE.test(b.sh)) {
      c = JSON.stringify({ sh: b.sh });
    }
    await db.telemetryEvent.create({ data: { cid, v, t, mode, res, c } });
    return new NextResponse(null, { status: 204, headers: CORS });
  } catch {
    return new NextResponse(null, { status: 400, headers: CORS });
  }
}
