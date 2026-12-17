import { NextRequest, NextResponse } from "next/server";
import {
  cleanCid, throttled, markPoll, gcTours, parsePlayers,
  parseReports, maybeAdvance,
} from "@/lib/tour";
import { db } from "@/lib/db";

export const runtime = "nodejs";

/* ═══ v9.20 — ออกจากทัวร์ ═══
   POST {cid,tourId}
   - ห้องรอ: ถอนตัวออกจากรายชื่อ
   - กำลังแข่ง: ยอมแพ้แมตช์ที่ค้างอยู่ (อีกฝั่งผ่านทันที) */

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
    if (!cid || !/^[A-Z0-9]{4,8}$/.test(tourId)) {
      return NextResponse.json({ error: "ข้อมูลไม่ถูกต้อง" }, { status: 400, headers: CORS });
    }
    markPoll(cid);
    await gcTours();

    const tour = await db.tour.findUnique({ where: { id: tourId } });
    if (!tour) return NextResponse.json({ ok: true }, { headers: CORS });

    if (tour.status === "open") {
      const players = parsePlayers(tour.players).filter(p => p.cid !== cid);
      await db.tour.update({ where: { id: tourId }, data: { players: JSON.stringify(players) } });
      return NextResponse.json({ ok: true, removed: true }, { headers: CORS });
    }

    /* running: ยอมแพ้แมตช์ที่ค้าง */
    if (tour.status === "running") {
      const pend = await db.tourMatch.findMany({ where: { tourId, winnerCid: null } });
      for (const m of pend) {
        if (m.cidA !== cid && m.cidB !== cid) continue;
        if (!m.cidB) continue; /* บาย — ปล่อยให้ autoResolve จัด */
        const reps: { cid: string; winner: string; ts: number }[] = [];
        const winner = m.cidA === cid ? m.cidB : m.cidA;
        await db.tourMatch.update({
          where: { id: m.id },
          data: { winnerCid: winner, reports: JSON.stringify(reps.concat(parseReports(m.reports))) },
        });
        await maybeAdvance(tourId);
      }
    }
    return NextResponse.json({ ok: true }, { headers: CORS });
  } catch {
    return NextResponse.json({ error: "ผิดพลาด" }, { status: 400, headers: CORS });
  }
}
