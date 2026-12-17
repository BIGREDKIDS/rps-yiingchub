import { NextRequest, NextResponse } from "next/server";
import { guard, audit, clientIp } from "@/lib/admin";
import { db } from "@/lib/db";

export const runtime = "nodejs";

/* ═══ v9.19 — แก้ไขร้านค้าจากแดชบอร์ด (Remote Shop) ═══
   GET  → { override: [...] | null }  (null = เกมใช้ร้านค้าเริ่มต้นในตัว)
   POST { items:[...] } → บันทึกทับทั้งชุด (เกมทุกเครื่องได้ภายใน 45 วิ)
   POST { reset:true }  → ลบทับ กลับไปใช้ร้านค้าเริ่มต้นของเกม
   ชนิดสินค้า: av (อวตาร emoji) / ti (ฉายา) / bo (บูสเตอร์ — เฉพาะ id มาตรฐาน) */

const ALLOWED_SEC = ["av", "ti", "bo"];
const ALLOWED_BO = ["xp2x", "shield", "life"];
const ID_RE = /^[a-z0-9-]{1,16}$/i;
const MAX_ITEMS = 60;

type RawItem = {
  sec?: unknown; e?: unknown; id?: unknown; p?: unknown;
  nm?: { en?: unknown; th?: unknown };
};

function cleanItems(raw: unknown): { items: Record<string, unknown>[] | null; err?: string } {
  if (!Array.isArray(raw)) return { items: null, err: "items ต้องเป็น array" };
  if (raw.length > MAX_ITEMS) return { items: null, err: `สินค้าเยอะเกิน (สูงสุด ${MAX_ITEMS})` };
  const out: Record<string, unknown>[] = [];
  for (const r of raw as RawItem[]) {
    if (!r || typeof r !== "object") return { items: null, err: "สินค้าไม่ถูกต้อง" };
    const sec = String(r.sec ?? "");
    if (!ALLOWED_SEC.includes(sec)) return { items: null, err: "ส่วนสินค้า (sec) ต้องเป็น av/ti/bo" };
    const p = Math.floor(Number(r.p));
    if (!Number.isFinite(p) || p < 0 || p > 1_000_000) return { items: null, err: "ราคาต้องเป็น 0..1,000,000" };
    const nm = {
      en: String(r.nm?.en ?? "").slice(0, 40),
      th: String(r.nm?.th ?? "").slice(0, 40),
    };
    if (sec === "av") {
      const e = String(r.e ?? "").slice(0, 4);
      if (!e) return { items: null, err: "สินค้า av ต้องมีอิโมจิ (e)" };
      out.push({ sec, e, p, nm });
    } else {
      const id = String(r.id ?? "");
      if (!ID_RE.test(id)) return { items: null, err: "ไอดีสินค้าต้องเป็น a-z 0-9 ยาว 1-16" };
      if (sec === "bo" && !ALLOWED_BO.includes(id)) {
        return { items: null, err: "บูสเตอร์อนุญาตเฉพาะ xp2x / shield / life" };
      }
      out.push({ sec, id, p, nm });
    }
  }
  return { items: out };
}

export async function GET(req: Request) {
  const g = await guard(req); if (g) return g;
  const row = await db.setting.findUnique({ where: { key: "shopOverride" } });
  let override: unknown = null;
  try { override = row ? JSON.parse(row.value) : null; } catch { override = null; }
  return NextResponse.json({ override });
}

export async function POST(req: NextRequest) {
  const g = await guard(req); if (g) return g;
  try {
    const b = (await req.json()) as { items?: unknown; reset?: unknown };

    if (b.reset === true) {
      await db.setting.deleteMany({ where: { key: "shopOverride" } });
      await audit("shop.reset", "ร้านค้ากลับไปใช้ค่าเริ่มต้นของเกม", clientIp(req));
      return NextResponse.json({ ok: true, override: null });
    }

    const { items, err } = cleanItems(b.items);
    if (err || !items) return NextResponse.json({ error: err || "items ไม่ถูกต้อง" }, { status: 400 });
    const nAv = items.filter(i => i.sec === "av").length;
    const nTi = items.filter(i => i.sec === "ti").length;
    const nBo = items.filter(i => i.sec === "bo").length;
    await db.setting.upsert({
      where: { key: "shopOverride" },
      create: { key: "shopOverride", value: JSON.stringify(items) },
      update: { value: JSON.stringify(items) },
    });
    await audit("shop.update", `ร้านค้าใหม่: อวตาร ${nAv} · ฉายา ${nTi} · บูสเตอร์ ${nBo} (ส่งถึงเกมทุกเครื่องใน 45 วิ)`, clientIp(req));
    return NextResponse.json({ ok: true, count: items.length });
  } catch {
    return NextResponse.json({ error: "รูปแบบคำขอผิด" }, { status: 400 });
  }
}
