import { NextRequest, NextResponse } from "next/server";
import { guard } from "@/lib/admin";
import { db } from "@/lib/db";

export const runtime = "nodejs";

type DayRow = { d: string; players: number; matches: number };

export async function GET(req: NextRequest) {
  const g = await guard(req); if (g) return g;

  const days = Math.min(Math.max(parseInt(req.nextUrl.searchParams.get("days") || "14", 10) || 14, 1), 60);
  const start = new Date(); start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - (days - 1));

  const events = await db.telemetryEvent.findMany({
    where: { createdAt: { gte: start } },
    select: { cid: true, t: true, mode: true, res: true, v: true, createdAt: true },
  });

  // ── รวมต่อวัน ──
  const series: DayRow[] = [];
  const byDay = new Map<string, { players: Set<string>; matches: number }>();
  for (let i = 0; i < days; i++) {
    const d = new Date(start); d.setDate(start.getDate() + i);
    const key = d.toISOString().slice(0, 10);
    byDay.set(key, { players: new Set(), matches: 0 });
    series.push({ d: key, players: 0, matches: 0 });
  }
  const modes = new Map<string, number>();
  const resCnt = { win: 0, lose: 0, draw: 0 };
  const versions = new Map<string, Set<string>>();
  const players = new Set<string>();

  for (const e of events) {
    const key = e.createdAt.toISOString().slice(0, 10);
    const row = byDay.get(key);
    if (row) {
      if (e.t === "boot") { row.players.add(e.cid); players.add(e.cid); }
      if (e.t === "match") row.matches += 1;
    }
    if (e.t === "match" && e.mode) modes.set(e.mode, (modes.get(e.mode) || 0) + 1);
    if (e.t === "match" && e.res && e.res in resCnt) resCnt[e.res as keyof typeof resCnt] += 1;
    if (e.t === "boot") {
      const vs = versions.get(e.v) || new Set<string>();
      vs.add(e.cid); versions.set(e.v, vs);
    }
  }
  for (const s of series) {
    const row = byDay.get(s.d);
    if (row) { s.players = row.players.size; s.matches = row.matches; }
  }

  const matches = events.filter(e => e.t === "match").length;
  const totalRes = resCnt.win + resCnt.lose + resCnt.draw;

  const recent = await db.telemetryEvent.findMany({
    orderBy: { id: "desc" }, take: 15,
  });

  return NextResponse.json({
    days, series,
    totalPlayers: players.size,
    totalMatches: matches,
    winRate: totalRes ? Math.round((resCnt.win / totalRes) * 100) : null,
    modes: [...modes.entries()].map(([mode, n]) => ({ mode, n })).sort((a, b) => b.n - a.n),
    results: resCnt,
    clientVersions: [...versions.entries()].map(([v, s]) => ({ v, players: s.size })).sort((a, b) => b.players - a.players),
    testEvents: await db.telemetryEvent.count({ where: { cid: { startsWith: "test-" } } }),
    recent,
  });
}
