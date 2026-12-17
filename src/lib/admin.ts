import { createHash, randomBytes, timingSafeEqual } from "crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";

/* ═══ RPS Admin auth core (Task 25) ═══
   - รหัสผ่านเก็บเป็น sha256(pepper + password) ในตาราง Setting (key=adminHash)
   - session token สุ่ม 32 ไบต์ เก็บในตาราง AdminSession + cookie HttpOnly (อายุ 12 ชม.)
   - rate limit ล็อกอิน: 5 ครั้งผิด/15 นาที ต่อ IP */

export const ADMIN_COOKIE = "rps_admin";
export const SESSION_HOURS = 12;
const PEPPER = "rps-admin-dashboard::v1::pepper";
// รหัสผ่านเริ่มต้นถูกเอาออกจาก repo public — ตั้งผ่าน env ADMIN_DEFAULT_PASSWORD ตอน deploy
// (โฮสต์จริงมี Setting.adminHash อยู่แล้ว บรรทัดนี้จึงไม่ถูกใช้)
export const DEFAULT_PASSWORD = process.env.ADMIN_DEFAULT_PASSWORD ?? "";

// ── in-memory login rate limit ──
const fails = new Map<string, { n: number; lockUntil: number }>();
const MAX_FAILS = 5;
const LOCK_MS = 15 * 60 * 1000;

export function sha(s: string): string {
  return createHash("sha256").update(PEPPER + s).digest("hex");
}

export function safeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a), bb = Buffer.from(b);
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}

export async function ensurePasswordHash(): Promise<void> {
  const row = await db.setting.findUnique({ where: { key: "adminHash" } });
  if (!row) {
    await db.setting.create({ data: { key: "adminHash", value: sha(DEFAULT_PASSWORD) } });
  }
}

export function clientIp(req: Request): string {
  const xf = req.headers.get("x-forwarded-for");
  return (xf ? xf.split(",")[0].trim() : null) || req.headers.get("x-real-ip") || "local";
}

export function isLocked(ip: string): { locked: boolean; retrySec: number } {
  const f = fails.get(ip);
  if (!f) return { locked: false, retrySec: 0 };
  const left = f.lockUntil - Date.now();
  if (left > 0) return { locked: true, retrySec: Math.ceil(left / 1000) };
  return { locked: false, retrySec: 0 };
}

export function recordFail(ip: string): void {
  const f = fails.get(ip) || { n: 0, lockUntil: 0 };
  f.n += 1;
  if (f.n >= MAX_FAILS) { f.lockUntil = Date.now() + LOCK_MS; f.n = 0; }
  fails.set(ip, f);
}

export function clearFails(ip: string): void { fails.delete(ip); }

export async function audit(action: string, detail?: string, ip?: string): Promise<void> {
  try {
    await db.auditLog.create({ data: { action, detail: detail?.slice(0, 2000) ?? null, ip: ip ?? null } });
  } catch { /* audit ล้มเหลวได้ ไม่กระทบคำขอหลัก */ }
}

/** สร้าง session + ตั้ง cookie ให้ response — คืน NextResponse เดิมพร้อม cookie */
export async function createSession(res: NextResponse): Promise<NextResponse> {
  const token = randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + SESSION_HOURS * 3600 * 1000);
  await db.adminSession.create({ data: { token, expiresAt } });
  res.cookies.set(ADMIN_COOKIE, token, {
    httpOnly: true, sameSite: "lax", path: "/", maxAge: SESSION_HOURS * 3600,
  });
  return res;
}

export async function isAdmin(req: Request): Promise<boolean> {
  const token = readCookie(req, ADMIN_COOKIE);
  if (!token) return false;
  const s = await db.adminSession.findUnique({ where: { token } });
  if (!s) return false;
  if (s.expiresAt.getTime() < Date.now()) {
    await db.adminSession.delete({ where: { token } }).catch(() => {});
    return false;
  }
  return true;
}

export function unauthorized(): NextResponse {
  return NextResponse.json({ error: "ต้องเข้าสู่ระบบแอดมินก่อน" }, { status: 401 });
}

export function readCookie(req: Request, name: string): string | null {
  const c = req.headers.get("cookie");
  if (!c) return null;
  for (const part of c.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return decodeURIComponent(v.join("="));
  }
  return null;
}

/** ใช้กับ route handler ที่ต้องยืนยัน — คืน null ถ้าผ่าน หรือ response 401 */
export async function guard(req: Request): Promise<NextResponse | null> {
  return (await isAdmin(req)) ? null : unauthorized();
}
