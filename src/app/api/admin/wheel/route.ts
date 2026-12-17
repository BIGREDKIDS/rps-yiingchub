import { NextRequest, NextResponse } from "next/server";
import { guard, audit, clientIp } from "@/lib/admin";
import { db } from "@/lib/db";

export const runtime = "nodejs";

/* ═══ v9.20 — กงล้อนำโชค: ควบคุมจากแดชบอร์ด ═══
   GET    → { override: {segs:[...], cost} | null, stats }  (null = เกมใช้ค่าเริ่มต้น)
   POST   { segs:[...], cost } → บันทึกทับ (เกมทุกเครื่องได้ภายใน 45 วิ)
   POST   { reset:true } → ลบทับ กลับไปใช้วงล้อเริ่มต้นของเกม
   ช่องวงล้อ: สี + ป้าย + ชนิดรางวัล (coins | xp) + น้ำหนักโอกาส (1-10000 = ตั้ง % ได้ละเอียด 0.01%: w = %×100)
   v9.21 — GET เพิ่ม stats จาก beacon wheel_spin (24 ชม. + ทั้งหมด + รายการล่าสุด)
   v9.24 — w 1..10000 (เดิม 1..100) รองรับแดชบอร์ดตั้งเปอร์เซ็นต์โอกาสตรง ๆ */

const COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const MAX_SEGS = 12;
const MIN_SEGS = 4;

type RawSeg = { c?: unknown; lb?: unknown; coins?: unknown; xp?: unknown; w?: unknown };

function cleanSegs(raw: unknown): { segs: Record<string, unknown>[] | null; err?: string } {
  if (!Array.isArray(raw)) return { segs: null, err: "segs ต้องเป็น array" };
  if (raw.length < MIN_SEGS) return { segs: null, err: `ต้องมีอย่างน้อย ${MIN_SEGS} ช่อง` };
  if (raw.length > MAX_SEGS) return { segs: null, err: `ช่องเยอะเกิน (สูงสุด ${MAX_SEGS})` };
  const out: Record<string, unknown>[] = [];
  for (const r of raw as RawSeg[]) {
    if (!r || typeof r !== "object") return { segs: null, err: "ช่องไม่ถูกต้อง" };
    const c = String(r.c ?? "");
    if (!COLOR_RE.test(c)) return { segs: null, err: "สีต้องเป็น hex 6 หลัก เช่น #22c55e" };
    const coins = Math.floor(Number(r.coins) || 0);
    const xp = Math.floor(Number(r.xp) || 0);
    if (coins <= 0 && xp <= 0) return { segs: null, err: "แต่ละช่องต้องมีรางวัล เหรียญหรือ XP อย่างน้อย 1" };
    if (coins > 0 && xp > 0) return { segs: null, err: "เลือกรางวัลได้อย่างละชนิด (เหรียญหรือ XP)" };
    if (coins < 0 || coins > 1_000_000) return { segs: null, err: "เหรียญต้องเป็น 0..1,000,000" };
    if (xp < 0 || xp > 50_000) return { segs: null, err: "XP ต้องเป็น 0..50,000" };
    const w = Math.max(1, Math.min(10000, Math.floor(Number(r.w) || 1)));
    const lb = String(r.lb ?? "").slice(0, 14);
    out.push({ c, lb, coins: coins > 0 ? coins : 0, xp: xp > 0 ? xp : 0, w });
  }
  return { segs: out };
}

export async function GET(req: Request) {
  const g = await guard(req); if (g) return g;
  const row = await db.setting.findUnique({ where: { key: "wheelOverride" } });
  let override: unknown = null;
  try { override = row ? JSON.parse(row.value) : null; } catch { override = null; }

  /* v9.21 — สถิติการหมุนจริงจากเกม (beacon wheel_spin: res = c<coins> | x<xp>) */
  const since24 = new Date(Date.now() - 24 * 3600_000);
  const [rows24, nAll, recentRaw] = await Promise.all([
    db.telemetryEvent.findMany({ where: { t: "wheel_spin", createdAt: { gte: since24 } }, select: { res: true, mode: true }, take: 5000 }),
    db.telemetryEvent.count({ where: { t: "wheel_spin" } }),
    db.telemetryEvent.findMany({ where: { t: "wheel_spin" }, orderBy: { id: "desc" }, take: 12, select: { cid: true, v: true, res: true, mode: true, createdAt: true } }),
  ]);
  let coins24 = 0, xp24 = 0, free24 = 0;
  for (const r of rows24) {
    const m = /^([cx])([0-9]{1,6})$/.exec(r.res || "");
    if (!m) continue;
    const n = parseInt(m[2], 10);
    if (m[1] === "c") coins24 += n; else xp24 += n;
    if (r.mode === "free") free24++;
  }
  const stats = {
    n24: rows24.length, coins24, xp24, free24, nAll,
    recent: recentRaw.map(r => ({
      cid: r.cid, v: r.v, res: r.res || "", mode: r.mode || "",
      at: r.createdAt.toISOString(),
    })),
  };
  return NextResponse.json({ override, stats });
}

export async function POST(req: NextRequest) {
  const g = await guard(req); if (g) return g;
  try {
    const b = (await req.json()) as { segs?: unknown; cost?: unknown; reset?: unknown };

    if (b.reset === true) {
      await db.setting.deleteMany({ where: { key: "wheelOverride" } });
      await audit("wheel.reset", "กงล้อกลับไปใช้ค่าเริ่มต้นของเกม", clientIp(req));
      return NextResponse.json({ ok: true, override: null });
    }

    const { segs, err } = cleanSegs(b.segs);
    if (err || !segs) return NextResponse.json({ error: err || "segs ไม่ถูกต้อง" }, { status: 400 });
    const cost = Math.max(0, Math.min(100_000, Math.floor(Number(b.cost) || 0)));
    const payload = JSON.stringify({ segs, cost });
    await db.setting.upsert({
      where: { key: "wheelOverride" },
      create: { key: "wheelOverride", value: payload },
      update: { value: payload },
    });
    await audit("wheel.update", `กงล้อ ${segs.length} ช่อง · หมุน ${cost === 0 ? "ฟรี" : "🪙" + cost}`, clientIp(req));
    return NextResponse.json({ ok: true, override: { segs, cost } });
  } catch {
    return NextResponse.json({ error: "ผิดพลาด" }, { status: 400 });
  }
}
