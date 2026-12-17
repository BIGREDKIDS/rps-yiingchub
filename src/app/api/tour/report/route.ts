import { NextRequest, NextResponse } from "next/server";
import {
  cleanCid, throttled, markPoll, parseReports,
  maybeAdvance, type Report,
} from "@/lib/tour";
import { db } from "@/lib/db";

export const runtime = "nodejs";

/* ═══ v9.20 — รายงานผลแมตช์ (จากทั้งสองฝั่งของห้อง ntfy) ═══
   POST {cid,tourId,round,mslot,winner}
   - ทั้งสองฝั่งเห็นตรงกัน → เดินสายต่อ
   - ไม่ตรงกัน → ล้างผล + เปลี่ยนห้องใหม่ (เล่นซ้ำ)
   - รายงานเดี่ยว: รออีกฝั่งถึง 90 วิ (state จะตัดสินแทน) */

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

export async function OPTIONS() { return new NextResponse(null, { status: 204, headers: CORS }); }

export async function POST(req: NextRequest) {
  try {
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
    if (throttled(ip)) return new NextResponse(null, { status: 429, headers: CORS });

    const b = await req.json().catch(() => ({})) as Record<string, unknown>;
    const cid = cleanCid(b.cid);
    const tourId = String(b.tourId ?? "").toUpperCase();
    const round = Math.floor(Number(b.round));
    const mslot = Math.floor(Number(b.mslot));
    const winner = cleanCid(b.winner);
    if (!cid || !/^[A-Z0-9]{4,8}$/.test(tourId) || !winner) {
      return NextResponse.json({ error: "ข้อมูลไม่ถูกต้อง" }, { status: 400, headers: CORS });
    }
    markPoll(cid);

    const m = await db.tourMatch.findFirst({
      where: { tourId, round, mslot: Number.isFinite(mslot) ? mslot : -1 },
    });
    if (!m) return NextResponse.json({ error: "ไม่พบแมตช์" }, { status: 404, headers: CORS });
    if (m.cidA !== cid && m.cidB !== cid) {
      return NextResponse.json({ error: "คุณไม่ได้เล่นแมตช์นี้" }, { status: 403, headers: CORS });
    }
    if (m.cidA !== winner && m.cidB !== winner) {
      return NextResponse.json({ error: "ผู้ชนะไม่อยู่ในแมตช์" }, { status: 400, headers: CORS });
    }
    if (m.winnerCid) return NextResponse.json({ ok: true, settled: true }, { headers: CORS });

    const reps: Report[] = parseReports(m.reports).filter(r => r.cid !== cid);
    reps.push({ cid, winner, ts: Date.now() });

    if (reps.length >= 2) {
      const agree = reps[0].winner === reps[1].winner;
      if (agree) {
        await db.tourMatch.update({
          where: { id: m.id },
          data: { winnerCid: winner, reports: JSON.stringify(reps.slice(0, 2)) },
        });
        await maybeAdvance(tourId);
        return NextResponse.json({ ok: true, settled: true }, { headers: CORS });
      }
      /* รายงานขัดแย้ง → เล่นซ้ำในห้องใหม่ */
      const { genRoom } = await import("@/lib/tour");
      await db.tourMatch.update({
        where: { id: m.id },
        data: { reports: "[]", room: genRoom() },
      });
      return NextResponse.json({ ok: true, replay: true }, { headers: CORS });
    }

    await db.tourMatch.update({ where: { id: m.id }, data: { reports: JSON.stringify(reps) } });
    return NextResponse.json({ ok: true, waiting: true }, { headers: CORS });
  } catch {
    return NextResponse.json({ error: "ผิดพลาด" }, { status: 400, headers: CORS });
  }
}
