import { NextRequest, NextResponse } from "next/server";
import { cleanCid, throttled, markPoll, gcTours, parsePlayers, startTour, bracketOf } from "@/lib/tour";
import { db } from "@/lib/db";

export const runtime = "nodejs";

/* ═══ v9.20 — เริ่มทัวร์ (ใครก็เริ่มได้เมื่อมีอย่างน้อย 2 คน) ═══
   POST {cid,tourId} → จับคู่รอบแรก (ช่องที่ว่าง = รับบาย) */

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
    if (!tour) return NextResponse.json({ error: "ไม่พบทัวร์" }, { status: 404, headers: CORS });
    const players = parsePlayers(tour.players);
    if (!players.some(p => p.cid === cid)) {
      return NextResponse.json({ error: "คุณไม่ได้อยู่ในทัวร์นี้" }, { status: 403, headers: CORS });
    }

    const r = await startTour(tourId);
    if (!r.ok) return NextResponse.json({ error: r.err }, { status: 400, headers: CORS });

    const bracket = await bracketOf(tourId);
    const live = bracket.filter(m => !m.winner && !m.bye && m.room);
    const mine = live.find(m => m.a?.cid === cid || m.b?.cid === cid) || null;
    const opp = mine ? (mine.a?.cid === cid ? mine.b : mine.a) : null;
    return NextResponse.json({
      ok: true,
      bracket,
      my: mine ? { round: mine.round, mslot: mine.mslot, room: mine.room, opp } : null,
    }, { headers: CORS });
  } catch {
    return NextResponse.json({ error: "ผิดพลาด" }, { status: 400, headers: CORS });
  }
}
