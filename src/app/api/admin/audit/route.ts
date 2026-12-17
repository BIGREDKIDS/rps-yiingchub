import { NextRequest, NextResponse } from "next/server";
import { guard } from "@/lib/admin";
import { db } from "@/lib/db";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const g = await guard(req); if (g) return g;
  const rows = await db.auditLog.findMany({ orderBy: { id: "desc" }, take: 100 });
  return NextResponse.json({ rows });
}
