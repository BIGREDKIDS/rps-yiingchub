import { NextRequest, NextResponse } from "next/server";
import {
  ensurePasswordHash, isLocked, recordFail, clearFails, sha, safeEqual,
  createSession, clientIp, audit,
} from "@/lib/admin";
import { db } from "@/lib/db";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  const ip = clientIp(req);
  const lock = isLocked(ip);
  if (lock.locked) {
    return NextResponse.json(
      { error: `พยายามผิดหลายครั้ง — ลองใหม่ในอีก ${Math.ceil(lock.retrySec / 60)} นาที` },
      { status: 429 });
  }
  let password = "";
  try {
    const body = await req.json();
    password = typeof body?.password === "string" ? body.password : "";
  } catch { /* body ไม่ใช่ JSON */ }
  if (!password) return NextResponse.json({ error: "กรอกรหัสผ่านก่อน" }, { status: 400 });

  await ensurePasswordHash();
  const row = await db.setting.findUnique({ where: { key: "adminHash" } });
  if (!row || !safeEqual(sha(password), row.value)) {
    recordFail(ip);
    await audit("login.fail", `IP ${ip}`, ip);
    const nowLocked = isLocked(ip);
    return NextResponse.json(
      { error: nowLocked.locked ? "รหัสผ่านผิดหลายครั้ง — ล็อก 15 นาที" : "รหัสผ่านไม่ถูกต้อง" },
      { status: 401 });
  }
  clearFails(ip);
  await audit("login.ok", "เข้าสู่ระบบสำเร็จ", ip);
  const res = NextResponse.json({ ok: true });
  return createSession(res);
}
