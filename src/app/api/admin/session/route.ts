import { NextRequest, NextResponse } from "next/server";
import { isAdmin } from "@/lib/admin";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  return NextResponse.json({ authed: await isAdmin(req) });
}
