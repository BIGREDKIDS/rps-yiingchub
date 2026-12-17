import { NextRequest, NextResponse } from "next/server";
import {
  cleanCid, throttled, markPoll, gcTours, autoResolve,
  parsePlayers, bracketOf,
} from "@/lib/tour";
import { db } from "@/lib/db";

export const runtime = "nodejs";

/* ═══ v9.20 — สถานะทัวร์ (เกมยิงถามทุก 4 วิขณะอยู่หน้าทัวร์/รอแมตช์) ═══
   POST {cid,tourId} → {ok, tour, bracket, my:{round,mslot,room,opp}|null}
   - ทุกครั้งที่ยิง = หลักฐานว่าออนไลน์อยู่ (ฝั่งไหนหาย 2 นาที = ตัดสิทธิ์อัตโนมัติ)
   - ตรวจและเดินสายให้เองทุกครั้ง (แมตช์บาย/รายงานเดี่ยว/AFK) */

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
    if (!tour) return NextResponse.json({ ok: true, ended: true }, { headers: CORS });
    const players = parsePlayers(tour.players);
    if (!players.some(p => p.cid === cid)) {
      return NextResponse.json({ ok: true, ended: true }, { headers: CORS });
    }

    /* เดินสายอัตโนมัติก่อนตอบ (บาย / รายงานเดี่ยวเกินเวลา / AFK) */
    if (tour.status === "running") await autoResolve(tourId);

    const [t2, bracket] = await Promise.all([
      db.tour.findUnique({ where: { id: tourId } }),
      bracketOf(tourId),
    ]);
    if (!t2) return NextResponse.json({ ok: true, ended: true }, { headers: CORS });

    const live = bracket.filter(m => !m.winner && !m.bye && m.room);
    const mine = live.find(m => m.a?.cid === cid || m.b?.cid === cid) || null;
    const opp = mine ? (mine.a?.cid === cid ? mine.b : mine.a) : null;

    return NextResponse.json({
      ok: true,
      ended: false,
      tour: { id: t2.id, status: t2.status, size: t2.size, players, winnerCid: t2.winnerCid },
      bracket,
      my: mine ? { round: mine.round, mslot: mine.mslot, room: mine.room, opp } : null,
    }, { headers: CORS });
  } catch {
    return NextResponse.json({ error: "ผิดพลาด" }, { status: 400, headers: CORS });
  }
}
