import { NextRequest, NextResponse } from "next/server";
import { guard } from "@/lib/admin";
import { db } from "@/lib/db";

export const runtime = "nodejs";

/* ═══ v9.32 — จำนวนสลิปรอตรวจ (แดชบอร์ดแอดมิน) ═══
   GET /api/admin/pending-count → { pending }
   endpoint น้ำหนักเบา (count เดียว) สำหรับโพลแจ้งเตือนสลิปใหม่แบบเรียลไทม์ทุก 10 วิ
   แยกจาก /api/admin/orders เพราะ orders ดึงรายการ 120 แถว + boot เวอร์ชันเชลล์ หนักเกินโพลบ่อย */

export async function GET(req: NextRequest) {
  const g = await guard(req); if (g) return g;
  try {
    const pending = await db.coinOrder.count({ where: { status: "pending" } });
    return NextResponse.json({ pending });
  } catch {
    return NextResponse.json({ error: "ผิดพลาด" }, { status: 400 });
  }
}
