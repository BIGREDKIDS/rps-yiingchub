import { NextRequest, NextResponse } from "next/server";
import {
  cleanCid, cleanProfile, throttled, gcTours, findOpenTour, markPoll,
  genTourId, parsePlayers, bracketOf, startTour, MAX_PLAYERS, type TourPlayer,
} from "@/lib/tour";
import { db } from "@/lib/db";

export const runtime = "nodejs";

/* ═══ v9.20 — เข้าร่วมทัวร์นาเมนต์ออนไลน์ ═══
   POST {cid,name,avatar,lv,tourId?} (Content-Type: text/plain — กัน preflight จาก file:// APK)
   - มี tourId ที่ตัวเองอยู่แล้ว → คืนสถานะ (rejoin)
   - ไม่งั้น: หาห้องรอที่ไม่เต็ม → ไม่มีก็สร้างใหม่
   - เต็ม 4 คน → เริ่มอัตโนมัติ */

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
    if (!cid) return NextResponse.json({ error: "cid ไม่ถูกต้อง" }, { status: 400, headers: CORS });
    markPoll(cid);
    await gcTours();

    /* rejoin ทัวร์ที่ตัวเองอยู่ */
    const wantId = String(b.tourId ?? "").toUpperCase();
    if (wantId) {
      const t = await db.tour.findUnique({ where: { id: wantId } });
      if (t) {
        const players = parsePlayers(t.players);
        if (players.some(p => p.cid === cid)) {
          return NextResponse.json({ ok: true, ...(await stateFor(t.id, cid)) }, { headers: CORS });
        }
        if (t.status !== "open") {
          return NextResponse.json({ error: "ทัวร์เริ่มไปแล้ว" }, { status: 409, headers: CORS });
        }
      }
    }

    /* หาห้องรอ / สร้างใหม่ */
    let tour = await findOpenTour();
    const prof = cleanProfile(b);
    if (!tour) {
      let id = genTourId();
      for (let i = 0; i < 5; i++) {
        if (!(await db.tour.findUnique({ where: { id } }))) break;
        id = genTourId();
      }
      tour = await db.tour.create({ data: { id, status: "open", size: MAX_PLAYERS, players: "[]" } });
    }
    const players = parsePlayers(tour.players);
    const me: TourPlayer = { cid, ...prof, seed: players.length };
    const idx = players.findIndex(p => p.cid === cid);
    if (idx >= 0) players[idx] = me; else players.push(me);
    await db.tour.update({ where: { id: tour.id }, data: { players: JSON.stringify(players) } });

    /* เต็ม → เริ่มเอง */
    let started = false;
    if (players.length >= MAX_PLAYERS) {
      const r = await startTour(tour.id);
      started = r.ok;
    }
    const st = await stateFor(tour.id, cid);
    return NextResponse.json({ ok: true, started, ...st }, { headers: CORS });
  } catch {
    return NextResponse.json({ error: "ผิดพลาด" }, { status: 400, headers: CORS });
  }
}

async function stateFor(tourId: string, cid: string) {
  const [tour, bracket] = await Promise.all([
    db.tour.findUnique({ where: { id: tourId } }),
    bracketOf(tourId),
  ]);
  if (!tour) return { tour: null, my: null };
  const players = parsePlayers(tour.players);
  const live = bracket.filter(m => !m.winner && !m.bye && m.room);
  const mine = live.find(m => m.a?.cid === cid || m.b?.cid === cid) || null;
  const opp = mine ? (mine.a?.cid === cid ? mine.b : mine.a) : null;
  return {
    tour: { id: tour.id, status: tour.status, size: tour.size, players, winnerCid: tour.winnerCid },
    bracket,
    my: mine ? { round: mine.round, mslot: mine.mslot, room: mine.room, opp } : null,
  };
}
