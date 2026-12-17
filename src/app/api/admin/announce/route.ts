import { NextRequest, NextResponse } from "next/server";
import { guard, audit, clientIp } from "@/lib/admin";
import { db } from "@/lib/db";

export const runtime = "nodejs";

/* ═══ v9.19 — ประกาศถึงผู้เล่นทุกเครื่อง (Remote Announcement) ═══
   GET  → { announce: {id, text} | null }
   POST { text }     → ตั้งประกาศใหม่ (เกมเปิดโชว์ครั้งเดียวต่อเครื่อง ผ่าน id)
   POST { clear:true } → ลบประกาศ */

export async function GET(req: Request) {
  const g = await guard(req); if (g) return g;
  const row = await db.setting.findUnique({ where: { key: "announce" } });
  let announce: unknown = null;
  try { announce = row ? JSON.parse(row.value) : null; } catch { announce = null; }
  return NextResponse.json({ announce });
}

export async function POST(req: NextRequest) {
  const g = await guard(req); if (g) return g;
  try {
    const b = (await req.json()) as { text?: unknown; clear?: unknown };

    if (b.clear === true) {
      await db.setting.deleteMany({ where: { key: "announce" } });
      await audit("announce.clear", "ลบประกาศ", clientIp(req));
      return NextResponse.json({ ok: true, announce: null });
    }

    const text = typeof b.text === "string" ? b.text.trim().slice(0, 200) : "";
    if (!text) return NextResponse.json({ error: "กรอกข้อความประกาศก่อน" }, { status: 400 });

    const announce = { id: Date.now().toString(36), text };
    await db.setting.upsert({
      where: { key: "announce" },
      create: { key: "announce", value: JSON.stringify(announce) },
      update: { value: JSON.stringify(announce) },
    });
    await audit("announce.send", `📢 ${text}`, clientIp(req));
    return NextResponse.json({ ok: true, announce });
  } catch {
    return NextResponse.json({ error: "รูปแบบคำขอผิด" }, { status: 400 });
  }
}
