import { NextRequest, NextResponse } from "next/server";
import { guard, clientIp, audit } from "@/lib/admin";
import { db } from "@/lib/db";

export const runtime = "nodejs";

/** ล้างข้อมูล telemetry ทดสอบ (cid ขึ้นต้น test-) ก่อนเปิดใช้ของจริง */
export async function POST(req: NextRequest) {
  const g = await guard(req); if (g) return g;
  const r = await db.telemetryEvent.deleteMany({ where: { cid: { startsWith: "test-" } } });
  await audit("telemetry.clearTest", `ลบข้อมูลทดสอบ ${r.count} เหตุการณ์`, clientIp(req));
  return NextResponse.json({ ok: true, deleted: r.count });
}
