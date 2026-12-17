import { NextResponse } from "next/server";
import { guard } from "@/lib/admin";
import { db } from "@/lib/db";

export const runtime = "nodejs";

/* ═══ v9.19 — รายชื่อผู้เล่น + สถานะออนไลน์ (heartbeat ผ่าน /api/config) ═══
   ออนไลน์ = ping ล่าสุดภายใน 90 วิ */

const ONLINE_MS = 90_000;

export async function GET(req: Request) {
  const g = await guard(req); if (g) return g;

  const players = await db.player.findMany({ orderBy: { lastSeen: "desc" }, take: 300 });
  const now = Date.now();

  /* v9.29 — เวอร์ชันเชลล์ APK (sh) ล่าสุดของแต่ละเครื่อง จาก beacon boot
     แอดมินเห็นทันทีว่าเครื่องไหนยังเป็นเชลล์เก่า (แนบสลิป/บันทึก QR ต้องอัปเกรด) */
  const cids = players.map(p => p.cid);
  const boots = cids.length ? await db.telemetryEvent.findMany({
    where: { t: "boot", cid: { in: cids } },
    orderBy: { createdAt: "desc" }, take: 1200,
    select: { cid: true, c: true },
  }) : [];
  const shellMap = new Map<string, string | null>();
  for (const b of boots) {
    if (shellMap.has(b.cid)) continue; // เรียง desc แล้ว → ตัวแรกต่อ cid = ล่าสุด
    let sh: string | null = null;
    try { const c = b.c ? JSON.parse(b.c) : null; sh = c && typeof c.sh === "string" ? c.sh : null; } catch { sh = null; }
    shellMap.set(b.cid, sh);
  }

  const rows = players.map(p => ({
    cid: p.cid,
    name: p.name,
    avatar: p.avatar,
    coins: p.coins,
    level: p.level,
    wins: p.wins,
    matches: p.matches,
    version: p.version,
    shell: shellMap.get(p.cid) ?? null,
    mode: p.mode,
    firstSeen: p.firstSeen.toISOString(),
    lastSeen: p.lastSeen.toISOString(),
    online: now - p.lastSeen.getTime() < ONLINE_MS,
  }));
  const active24h = await db.player.count({
    where: { lastSeen: { gte: new Date(now - 24 * 3600_000) } },
  });

  return NextResponse.json({
    onlineNow: rows.filter(r => r.online).length,
    total: rows.length,
    active24h,
    players: rows,
  });
}
