import { NextRequest, NextResponse } from "next/server";
import { guard, audit, clientIp } from "@/lib/admin";
import { db } from "@/lib/db";

export const runtime = "nodejs";

/* ═══ v9.19 — สั่งให้เหรียญผู้เล่นจากแดชบอร์ด ═══
   POST { target: {cid} | "online" | "all", amount, note? }
   - เกมจะได้รับเหรียญใน heartbeat ถัดไป (≤ 45 วิ) แล้ว ack กลับ → deliveredAt
   - ป้องกันมือลั่ว: amount 1..100,000 · "all" จำกัด 500 คน */

const ONLINE_MS = 90_000;
const CAP = 500;

export async function POST(req: NextRequest) {
  const g = await guard(req); if (g) return g;
  try {
    const b = (await req.json()) as { target?: unknown; amount?: unknown; note?: unknown };
    const amount = Math.floor(Number(b.amount));
    const note = typeof b.note === "string" && b.note.trim() ? b.note.trim().slice(0, 120) : null;
    if (!Number.isFinite(amount) || amount < 1 || amount > 100_000) {
      return NextResponse.json({ error: "จำนวนเหรียญต้องเป็น 1 ถึง 100,000" }, { status: 400 });
    }

    let cids: string[] = [];
    if (typeof b.target === "string" && (b.target === "online" || b.target === "all")) {
      const where = b.target === "online"
        ? { lastSeen: { gte: new Date(Date.now() - ONLINE_MS) } }
        : {};
      const ps = await db.player.findMany({ where, select: { cid: true }, orderBy: { lastSeen: "desc" }, take: CAP });
      cids = ps.map(p => p.cid);
      if (!cids.length) return NextResponse.json({ error: "ยังไม่มีผู้เล่นในกลุ่มนี้" }, { status: 404 });
    } else if (b.target && typeof b.target === "object" && typeof (b.target as { cid?: unknown }).cid === "string") {
      const cid = (b.target as { cid: string }).cid;
      // ไม่ต้องมี Player ก่อนก็ได้ — ผู้เล่นจะได้รับตอน boot/heartbeat แรกของเครื่องนั้น
      if (!/^[a-zA-Z0-9-]{4,24}$/.test(cid)) {
        return NextResponse.json({ error: "รูปแบบ cid ไม่ถูกต้อง" }, { status: 400 });
      }
      cids = [cid];
    } else {
      return NextResponse.json({ error: "target ไม่ถูกต้อง" }, { status: 400 });
    }

    await db.grant.createMany({
      data: cids.map(cid => ({ cid, amount, note, createdBy: "dashboard" })),
    });
    await audit("grant.coins", `🪙+${amount} → ${cids.length} คน${note ? " · " + note : ""}`, clientIp(req));

    return NextResponse.json({ ok: true, created: cids.length, amount, cids: cids.slice(0, 20) });
  } catch {
    return NextResponse.json({ error: "รูปแบบคำขอผิด" }, { status: 400 });
  }
}
