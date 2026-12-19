import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { edConfigured, edMe, edDonateUrl } from "@/lib/easydonate";
import { CUSTOM_MAX_COINS, CUSTOM_MIN_COINS, CUSTOM_MIN_THB, CUSTOM_ANCHORS } from "@/lib/topup";

export const runtime = "nodejs";

/* ═══ v9.19 — ประตู config สาธารณะของเกม (Remote Config) ═══
   GET /api/config?cid=&v=&name=&avatar=&coins=&lv=&wins=&matches=&mode=
   - upsert Player = heartbeat (เกมยิงมาทุก 45 วิ + ตอนกลับมาหน้าจอ)
   - คืนของที่แอดมินสั่งจากแดชบอร์ด: ร้านค้าทับ (shop) / ประกาศ (announce) / กงล้อทับ (wheel — v9.20) / เหรียญรอส่ง (grants)
   - เกมรับเหรียญแล้ว ack กลับด้วย POST /api/track {t:"grant_ack", gid} จึงถือว่าส่งสำเร็จ
   - ไม่มีข้อมูลส่วนตัว — ชื่อที่ผู้เล่นตั้งเองในเกม + สถิติเกมเท่านั้น */

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
};

const CID_RE = /^[a-zA-Z0-9-]{4,24}$/;
const hits = new Map<string, number[]>();
const WINDOW_MS = 60_000;
const MAX_PER_MIN = 40;

function throttled(ip: string): boolean {
  const now = Date.now();
  const arr = (hits.get(ip) || []).filter(t => now - t < WINDOW_MS);
  arr.push(now);
  hits.set(ip, arr);
  if (hits.size > 5000) hits.clear();
  return arr.length > MAX_PER_MIN;
}

function str(v: string | null, cap: number): string | null {
  return v && v.length ? v.slice(0, cap) : null;
}
function num(v: string | null): number | null {
  if (v === null || v === "") return null;
  const n = parseInt(v, 10);
  return Number.isFinite(n) ? Math.max(0, Math.min(9_999_999, n)) : null;
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS });
}

export async function GET(req: NextRequest) {
  try {
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
    if (throttled(ip)) return new NextResponse(null, { status: 429, headers: CORS });

    const q = req.nextUrl.searchParams;
    const cid = q.get("cid") || "";
    if (!CID_RE.test(cid)) return new NextResponse(null, { status: 400, headers: CORS });

    const data = {
      name: str(q.get("name"), 24),
      avatar: str(q.get("avatar"), 8),
      coins: num(q.get("coins")),
      level: num(q.get("lv")),
      wins: num(q.get("wins")),
      matches: num(q.get("matches")),
      version: str(q.get("v"), 16),
      mode: str(q.get("mode"), 16),
      lastSeen: new Date(),
    };
    await db.player.upsert({ where: { cid }, create: { cid, ...data }, update: data });

    const since14d = new Date(Date.now() - 14 * 3600_000);
    const [shopRow, annRow, wheelRow, grants, rejs] = await Promise.all([
      db.setting.findUnique({ where: { key: "shopOverride" } }),
      db.setting.findUnique({ where: { key: "announce" } }),
      db.setting.findUnique({ where: { key: "wheelOverride" } }),
      db.grant.findMany({ where: { cid, deliveredAt: null }, orderBy: { id: "asc" }, take: 20 }),
      /* v9.29 — คำสั่งซื้อที่ถูกปฏิเสธล่าละสุด (14 วิ) พร้อมเหตุผล — เกม toast แจ้งทันทีที่เห็น (dedup ฝั่งเกม)
         เดิมผู้เล่นรู้ว่าโดนปฏิเสธก็ต่อเมื่อเปิดหน้าเติมเหรียญเอง */
      db.coinOrder.findMany({
        where: { cid, status: "rejected", decidedAt: { gte: since14d } },
        orderBy: { decidedAt: "desc" }, take: 5,
        select: { id: true, coins: true, priceThb: true, adminNote: true, decidedAt: true },
      }),
    ]);

    let shop: unknown = null;
    try { shop = shopRow ? JSON.parse(shopRow.value) : null; } catch { shop = null; }
    let announce: unknown = null;
    try { announce = annRow ? JSON.parse(annRow.value) : null; } catch { announce = null; }
    let wheel: unknown = null;
    try { wheel = wheelRow ? JSON.parse(wheelRow.value) : null; } catch { wheel = null; }

    /* ═══ v9.33 — ช่องทางชำระเงิน EasyDonate ═══
       URL หน้าบริจาคเก็บใน Setting (edDonateUrl) ให้ heartbeat เร็ว ไม่รอ API ภายนอก
       รีเฟรชพื้นหลังผ่าน edMe() (cache 10 นาที + dedupe ใน lib) — ยังไม่มี = คืน null รอบแรก */
    const edOn = edConfigured();
    let edUrl: string | null = null;
    if (edOn) {
      try {
        const edRow = await db.setting.findUnique({ where: { key: "edDonateUrl" } });
        edUrl = edRow?.value || null;
        void edMe().then(me => {
          const u = edDonateUrl(me);
          if (u) db.setting.upsert({
            where: { key: "edDonateUrl" },
            create: { key: "edDonateUrl", value: u },
            update: { value: u },
          }).catch(() => {});
        }).catch(() => {});
      } catch { edUrl = null; }
    }

    return NextResponse.json(
      {
        ok: true,
        shop,
        announce,
        wheel,
        grants: grants.map(g => ({ gid: g.id, amount: g.amount, note: g.note })),
        rejs: rejs.map(r => ({ oid: r.id, coins: r.coins, priceThb: r.priceThb, note: r.adminNote, at: r.decidedAt ? r.decidedAt.toISOString() : null })),
        ed: { on: edOn, url: edUrl },
        /* v9.35 — จำกัดเลือกเหรียญเอง + จุดราคาอ้างอิงแพ็กเกจ (เกมคิดสูตร piecewise-linear เดียวกับเซิร์ฟเวอร์) */
        topup: { min: CUSTOM_MIN_COINS, max: CUSTOM_MAX_COINS, minThb: CUSTOM_MIN_THB, anchors: CUSTOM_ANCHORS },
      },
      { headers: CORS },
    );
  } catch {
    return new NextResponse(null, { status: 400, headers: CORS });
  }
}
