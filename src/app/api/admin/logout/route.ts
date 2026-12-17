import { NextRequest, NextResponse } from "next/server";
import { ADMIN_COOKIE, isAdmin, clientIp, audit } from "@/lib/admin";
import { db } from "@/lib/db";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  const token = req.headers.get("cookie")?.split(";")
    .map(s => s.trim().split("="))
    .find(([k]) => k === ADMIN_COOKIE)?.[1];
  if (token) {
    await db.adminSession.deleteMany({ where: { token } });
  }
  if (await isAdmin(req)) await audit("logout", "ออกจากระบบ", clientIp(req));
  const res = NextResponse.json({ ok: true });
  res.cookies.set(ADMIN_COOKIE, "", { httpOnly: true, path: "/", maxAge: 0 });
  return res;
}
