import { NextRequest, NextResponse } from "next/server";
import { ensurePasswordHash, sha, safeEqual, clientIp, audit, readCookie, ADMIN_COOKIE } from "@/lib/admin";
import { db } from "@/lib/db";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  // ต้องล็อกอินอยู่ก่อน (เช็ค session เองเพราะหลังเปลี่ยนรหัสจะกัน session อื่น)
  const token = readCookie(req, ADMIN_COOKIE);
  if (!token) return NextResponse.json({ error: "ต้องเข้าสู่ระบบก่อน" }, { status: 401 });
  const sess = await db.adminSession.findUnique({ where: { token } });
  if (!sess || sess.expiresAt.getTime() < Date.now()) {
    return NextResponse.json({ error: "session หมดอายุ ล็อกอินใหม่" }, { status: 401 });
  }

  let current = "", next = "";
  try {
    const b = await req.json();
    if (typeof b?.current === "string") current = b.current;
    if (typeof b?.next === "string") next = b.next;
  } catch { /* body ไม่ใช่ JSON */ }
  if (next.length < 8) return NextResponse.json({ error: "รหัสใหม่ต้องยาวอย่างน้อย 8 ตัวอักษร" }, { status: 400 });

  await ensurePasswordHash();
  const row = await db.setting.findUnique({ where: { key: "adminHash" } });
  if (!row || !safeEqual(sha(current), row.value)) {
    await audit("password.fail", "รหัสปัจจุบันไม่ถูก", clientIp(req));
    return NextResponse.json({ error: "รหัสผ่านปัจจุบันไม่ถูกต้อง" }, { status: 401 });
  }
  await db.setting.update({ where: { key: "adminHash" }, data: { value: sha(next) } });
  // กัน session อื่นที่ล็อกอินค้าง (เก็บ session ปัจจุบันไว้)
  await db.adminSession.deleteMany({ where: { token: { not: token } } });
  await audit("password.change", "เปลี่ยนรหัสผ่านแอดมินสำเร็จ", clientIp(req));
  return NextResponse.json({ ok: true });
}
