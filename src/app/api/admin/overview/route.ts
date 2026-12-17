import { NextRequest, NextResponse } from "next/server";
import { guard } from "@/lib/admin";
import { db } from "@/lib/db";
import { filesList, readManifest, gameAppVersion, apkInfo, lastPointer, PUBURL } from "@/lib/server-info";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const g = await guard(req); if (g) return g;

  const start = new Date(); start.setHours(0, 0, 0, 0);

  const onlineCut = new Date(Date.now() - 90_000);
  const [playersToday, matchesToday, totalEvents, sessions, onlineNow, playersTotal, annRow] = await Promise.all([
    db.telemetryEvent.findMany({ where: { t: "boot", createdAt: { gte: start } }, select: { cid: true }, distinct: ["cid"] }),
    db.telemetryEvent.count({ where: { t: "match", createdAt: { gte: start } } }),
    db.telemetryEvent.count(),
    db.adminSession.count({ where: { expiresAt: { gt: new Date() } } }),
    db.player.count({ where: { lastSeen: { gte: onlineCut } } }),
    db.player.count(),
    db.setting.findUnique({ where: { key: "announce" } }),
  ]);
  let announce: { id: string; text: string } | null = null;
  try { announce = annRow ? JSON.parse(annRow.value) : null; } catch { announce = null; }

  const files = filesList();
  const allSynced = files.filter(f => f.matchSource !== null).every(f => f.matchSource === true);

  return NextResponse.json({
    manifest: readManifest(),
    gameApp: gameAppVersion(),
    apk: apkInfo(),
    puburl: PUBURL,
    lastPtr: await lastPointer(),
    files,
    allSynced,
    playersToday: playersToday.length,
    matchesToday,
    totalEvents,
    adminSessions: sessions,
    onlineNow,
    playersTotal,
    announce,
    serverTime: new Date().toISOString(),
  });
}
