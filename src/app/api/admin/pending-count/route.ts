import { NextRequest, NextResponse } from "next/server";
import { guard } from "@/lib/admin";
import { db } from "@/lib/db";
import { runEasyDonateSync, edShouldAutoSync, edMarkSynced, edConfigured } from "@/lib/easydonate";

export const runtime = "nodejs";

/* ═══ v9.32 — จำนวนสลิปรอตรวจ (แดชบอร์ดแอดมิน) ═══
   GET /api/admin/pending-count → { pending }
   endpoint น้ำหนักเบา (count เดียว) สำหรับโพลแจ้งเตือนสลิปใหม่แบบเรียลไทม์ทุก 10 วิ
   แยกจาก /api/admin/orders เพราะ orders ดึงรายการ 120 แถว + boot เวอร์ชันเชลล์ หนักเกินโพลบ่อย

   ═══ v9.33 — จุดระบุดซิงก์ EasyDonate ═══
   ถ้ามีคำสั่งซื้อ payVia="easydonate" รอจับคู่ค้างอยู่ → ยิงซิงก์พื้นหลัง (ช่องว่าง ≥60 วิ
   กัน rate limit แพลตฟอร์ม) แดชบอร์ดที่เปิดอยู่จะเป็นตัวผลักให้บริจาคเข้ามาจับคู่อัตโนมัติ */

let edTriggered = false;

export async function GET(req: NextRequest) {
  const g = await guard(req); if (g) return g;
  try {
    const pending = await db.coinOrder.count({ where: { status: "pending" } });

    /* v9.33 — ซิงก์ ED พื้นหลังแบบ fire-and-forget (ไม่หน่วง endpoint โพล) */
    if (edConfigured() && pending > 0 && edShouldAutoSync()) {
      edMarkSynced("auto"); // mark ก่อน กัน trigger ซ้อนจากโพลถัดไป
      edTriggered = true;
      void runEasyDonateSync("auto", 2).catch(() => {});
    }

    const pendEd = edConfigured() && edTriggered
      ? await db.coinOrder.count({ where: { status: "pending", payVia: "easydonate" } })
      : 0;

    return NextResponse.json({ pending, pendingEd: pendEd });
  } catch {
    return NextResponse.json({ error: "ผิดพลาด" }, { status: 400 });
  }
}
