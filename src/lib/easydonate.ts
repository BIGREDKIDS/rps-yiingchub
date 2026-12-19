/* ═══ v9.33 — ช่องทางชำระเงิน EasyDonate (api.easydonate.app) ═══
   ผู้เล่นบริจาคผ่านหน้า https://easydonate.app/<username> (PromptPay / TrueMoney / SLIP_VERIFY ฯลฯ)
   เซิร์ฟเวอร์ดึงรายการบริจาคด้วย GET /donations → จับคู่กับ CoinOrder (payVia=easydonate)
   ตามจำนวนเงิน = ราคาแพ็กเกจ → อนุมัติอัตโนมัติ → ส่งเหรียญผ่าน Grant เดิม (เกมได้รับ ≤45 วิ)

   ความปลอดภัย: EASYDONATE_API_KEY อยู่ใน .env เท่านั้น (gitignored · ไม่เข้า gh-sync payload)
   API key format: ezdn_v1_* · Bearer auth · rate limit แพลตฟอร์ม 60 req/นาที (เรา throttle + cache เอง)
   envelope ตอบกลับ: { statusCode, data } */

export const ED_DONATE_BASE = "https://api.easydonate.app/api/v1";
export const ED_SITE_BASE = "https://easydonate.app";

const KEY = process.env.EASYDONATE_API_KEY || "";

export type EdMe = {
  id: string;
  username: string;
  displayName: string | null;
  role: string;
};

export type EdDonationParsed = {
  extId: string;
  name: string | null;
  amount: number;
  currency: string;
  channel: string | null;
  message: string | null;
  donatedAt: Date | null;
  raw: string;
};

export function edConfigured(): boolean {
  return KEY.startsWith("ezdn_v1_");
}

/** โชว์ในแดชบอร์ดได้เท่านั้น — ไม่เปิดเผย key เต็ม */
export function edKeyHint(): string | null {
  if (!KEY) return null;
  return "ezdn_v1_…" + KEY.slice(-4);
}

/* ── cache /me 10 นาที (status/config เรียกถี่) ── */
let meCache: { at: number; me: EdMe | null } | null = null;
let meError: string | null = null;
let meInflight: Promise<EdMe | null> | null = null;

export function edMeCached(): { me: EdMe | null; at: number; error: string | null } {
  return { me: meCache?.me ?? null, at: meCache?.at ?? 0, error: meError };
}

export async function edMe(force = false): Promise<EdMe | null> {
  if (!edConfigured()) return null;
  if (!force && meCache && Date.now() - meCache.at < 10 * 60_000) return meCache.me;
  if (meInflight) return meInflight;
  meInflight = edMeDo().finally(() => { meInflight = null; });
  return meInflight;
}

async function edMeDo(): Promise<EdMe | null> {
  try {
    const j = await edFetch("/me");
    const d = j?.data ?? {};
    const me: EdMe = {
      id: String(d.id ?? ""),
      username: String(d.username ?? ""),
      displayName: d.displayName ? String(d.displayName) : null,
      role: String(d.role ?? "USER"),
    };
    if (!me.username) throw new Error("no username");
    meCache = { at: Date.now(), me };
    meError = null;
    return me;
  } catch (e) {
    meError = e instanceof Error ? e.message : String(e);
    if (meCache) meCache.at = Date.now(); // กันยิงถี่เมื่อ down — cache อายุเดิม
    return null;
  }
}

/** URL หน้าบริจาคสาธารณะสำหรับผู้เล่น (มี username เท่านั้น — ถ้าดึงไม่ได้ = null) */
export function edDonateUrl(me: EdMe | null): string | null {
  return me && me.username ? `${ED_SITE_BASE}/${me.username}` : null;
}

/* ── fetch พื้นฐาน + unwrap envelope ── */
async function edFetch(path: string, qs?: Record<string, string | number | undefined>): Promise<{ statusCode: number; data: any }> {
  const url = new URL(ED_DONATE_BASE + path);
  for (const [k, v] of Object.entries(qs || {})) {
    if (v !== undefined && v !== null && v !== "") url.searchParams.set(k, String(v));
  }
  const ctrl = new AbortController();
  const to = setTimeout(() => ctrl.abort(), 15_000);
  try {
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${KEY}`, Accept: "application/json" },
      signal: ctrl.signal,
      cache: "no-store",
    });
    const text = await res.text();
    if (!res.ok) throw new Error(`HTTP ${res.status}: ${text.slice(0, 120)}`);
    let j: any;
    try { j = JSON.parse(text); } catch { throw new Error("bad JSON: " + text.slice(0, 120)); }
    if (typeof j?.statusCode === "number" && j.statusCode >= 400) throw new Error(`API ${j.statusCode}`);
    return j;
  } finally {
    clearTimeout(to);
  }
}

/* ── parse donation (ป้องกัน schema เปลี่ยน — เก็บ raw ไว้เสมอ) ── */
export function parseDonation(o: any): EdDonationParsed | null {
  if (!o || typeof o !== "object") return null;
  const extId = String(o.id ?? o.transactionId ?? o.donationId ?? o.uuid ?? "");
  if (!extId) return null;
  const amount = Number(o.amount ?? o.value ?? o.thb ?? 0);
  if (!Number.isFinite(amount) || amount <= 0) return null;
  const donatedAtRaw = o.createdAt ?? o.donatedAt ?? o.time ?? o.paidAt ?? null;
  let donatedAt: Date | null = null;
  if (donatedAtRaw) {
    const d = typeof donatedAtRaw === "number" ? new Date(donatedAtRaw > 1e12 ? donatedAtRaw : donatedAtRaw * 1000) : new Date(String(donatedAtRaw));
    donatedAt = isNaN(d.getTime()) ? null : d;
  }
  return {
    extId,
    name: o.name ?? o.donorName ?? o.nickname ?? o.username ?? null,
    amount,
    currency: String(o.currency ?? "THB"),
    channel: o.channel ?? o.channelName ?? o.paymentMethod ?? null,
    message: o.message ?? o.text ?? null,
    donatedAt,
    raw: JSON.stringify(o).slice(0, 4000),
  };
}

/* ── ดึงรายการบริจาค (paginated) ── */
export async function edListDonations(opts: {
  page?: number;
  size?: number;
  startDate?: Date;
}): Promise<{ items: EdDonationParsed[]; total: number; totalPage: number }> {
  const j = await edFetch("/donations", {
    page: opts.page ?? 1,
    size: opts.size ?? 100,
    startDate: opts.startDate ? opts.startDate.toISOString() : undefined,
  });
  const d = j?.data ?? {};
  const hist: any[] = Array.isArray(d.histories) ? d.histories : Array.isArray(d) ? d : [];
  const items = hist.map(parseDonation).filter((x): x is EdDonationParsed => !!x);
  return {
    items,
    total: Number(d.total ?? items.length) || 0,
    totalPage: Number(d.totalPage ?? 1) || 1,
  };
}

/* ═══ ซิงก์เข้า DB + จับคู่ออเดอร์ ═══
   - mutex เดียวกันทั้งโปรเซส (กันซิงก์พร้อมกัน → approve ซ้ำ)
   - throttle ให้ผู้เรียกต่างกันไม่ยิง API เกินจำเป็น (auto 60 วิ / มือ 15 วิ) */

let syncing: Promise<EdSyncResult> | null = null;
let lastAutoAt = 0;
export const ED_AUTO_GAP_MS = 60_000;
export const ED_MANUAL_GAP_MS = 15_000;

export function edLastSync(): { autoAt: number; error: string | null } {
  return { autoAt: lastAutoAt, error: edFetchError };
}
let edFetchError: string | null = null;

export type EdSyncResult = {
  ok: boolean;
  error?: string;
  fetched: number;
  inserted: number;
  matched: { orderId: number; donationExtId: string; amount: number; coins: number; cid: string }[];
  pendingLeft: number;
  trigger: string;
};

export function edShouldAutoSync(): boolean {
  return Date.now() - lastAutoAt >= ED_AUTO_GAP_MS;
}

export function edMarkSynced(trigger: string) {
  if (trigger === "auto") lastAutoAt = Date.now();
}

/** รันซิงก์ (ถ้ามีซิงก์กำลังรัน = รอใช้ผลเดียวกัน) */
export function runEasyDonateSync(trigger: "auto" | "manual" = "auto", maxPages = 3): Promise<EdSyncResult> {
  if (syncing) return syncing;
  syncing = doSync(trigger, maxPages).finally(() => { syncing = null; });
  return syncing;
}

async function doSync(trigger: string, maxPages: number): Promise<EdSyncResult> {
  const { db } = await import("@/lib/db");
  const res: EdSyncResult = { ok: true, fetched: 0, inserted: 0, matched: [], pendingLeft: 0, trigger };
  try {
    /* ดึงจาก API — ซิงก์ครั้งแรก (ตารางว่าง) ดึงหลายหน้า ครั้งถัด ๆ ไปเริ่มจาก sync ล่าสุด -1 ชม. (กัน gap) */
    const existing = await db.easyDonateDonation.count();
    let startDate: Date | undefined;
    if (existing > 0) {
      const last = await db.easyDonateDonation.findFirst({
        orderBy: [{ donatedAt: "desc" }, { id: "desc" }],
        select: { donatedAt: true, syncedAt: true },
      });
      const ref = last?.donatedAt ?? last?.syncedAt;
      if (ref) startDate = new Date(ref.getTime() - 60 * 60_000);
    }
    const seen = new Set<string>();
    for (let page = 1; page <= maxPages; page++) {
      const r = await edListDonations({ page, size: 100, startDate });
      res.fetched += r.items.length;
      for (const it of r.items) {
        if (seen.has(it.extId)) continue;
        seen.add(it.extId);
        const ex = await db.easyDonateDonation.findUnique({ where: { extId: it.extId }, select: { id: true } });
        if (ex) continue;
        await db.easyDonateDonation.create({
          data: {
            extId: it.extId,
            name: it.name?.slice(0, 80) ?? null,
            amount: it.amount,
            currency: it.currency.slice(0, 8),
            channel: it.channel ? String(it.channel).slice(0, 24) : null,
            message: it.message?.slice(0, 240) ?? null,
            donatedAt: it.donatedAt,
            raw: it.raw,
          },
        });
        res.inserted++;
      }
      if (page >= r.totalPage || r.items.length === 0) break;
    }
    edFetchError = null;
  } catch (e) {
    edFetchError = e instanceof Error ? e.message : String(e);
    res.ok = false;
    res.error = edFetchError;
    return res;
  }
  edMarkSynced(trigger);
  res.matched = await matchPendingOrders();
  res.pendingLeft = await db.coinOrder.count({ where: { status: "pending", payVia: "easydonate" } });
  return res;
}

/* จับคู่: บริจาค (ยังไม่ผูก) กับออเดอร์ ED pending — จำนวนเงินตรงราคาแพ็กเกจ · ออเดอร์เก่ากว่า = ได้ก่อน
   บริจาคใหม่กว่า = ใช้ก่อน (FIFO ฝั่งเงิน) · approve ภายใน transaction (updateMany where status=pending
   คืน count=1 เท่านั้น → ไม่ approve ซ้ำแม้ซิงก์พร้อมกัน) */
export async function matchPendingOrders(): Promise<EdSyncResult["matched"]> {
  const { db } = await import("@/lib/db");
  const { audit } = await import("@/lib/admin");
  const out: EdSyncResult["matched"] = [];
  const donations = await db.easyDonateDonation.findMany({
    where: { matchedOrderId: null },
    orderBy: [{ donatedAt: "asc" }, { id: "asc" }],
    take: 50,
  });
  if (!donations.length) return out;
  const orders = await db.coinOrder.findMany({
    where: { status: "pending", payVia: "easydonate" },
    orderBy: { id: "asc" },
    take: 50,
  });
  if (!orders.length) return out;
  const usedOrders = new Set<number>();
  const usedDonations = new Set<number>();
  for (const dn of donations) {
    const thb = Math.round(dn.amount);
    const order = orders.find(o => !usedOrders.has(o.id) && o.priceThb === thb);
    if (!order) continue;
    usedOrders.add(order.id);
    usedDonations.add(dn.id);
    const now = new Date();
    /* ธุรกรรมปลอดภัยจากการอนุมัติซ้ำ: updateMany เงื่อนไข status=pending */
    const up = await db.coinOrder.updateMany({
      where: { id: order.id, status: "pending" },
      data: { status: "approved", decidedAt: now, grantedAt: now, adminNote: null },
    });
    if (up.count !== 1) continue;
    await db.$transaction([
      db.easyDonateDonation.update({
        where: { id: dn.id },
        data: { matchedOrderId: order.id, matchedAt: now },
      }),
      db.grant.create({
        data: {
          cid: order.cid,
          amount: order.coins,
          note: `💠 ซื้อเหรียญ ${order.coins} เหรียญ (EasyDonate · สั่งซื้อ #${order.id})`,
          createdBy: `ed:${dn.extId}`,
        },
      }),
    ]);
    await audit(
      "easydonate.auto_approve",
      `จับคู่อัตโนมัติ: บริจาค ${dn.extId} (${dn.amount} บาท${dn.name ? " · " + dn.name : ""}) → คำสั่งซื้อ #${order.id} · ${order.name || order.cid} · +${order.coins} เหรียญ`
    );
    out.push({ orderId: order.id, donationExtId: dn.extId, amount: dn.amount, coins: order.coins, cid: order.cid });
  }
  return out;
}

/** ผูกบริจาคกับออเดอร์ด้วยมือ (แอดมิน) — approve ถ้าออเดอร์ยัง pending */
export async function bindDonationToOrder(donationId: number, orderId: number): Promise<{ ok: boolean; error?: string }> {
  const { db } = await import("@/lib/db");
  const { audit } = await import("@/lib/admin");
  const dn = await db.easyDonateDonation.findUnique({ where: { id: donationId } });
  if (!dn) return { ok: false, error: "ไม่พบรายการบริจาค" };
  if (dn.matchedOrderId) return { ok: false, error: "รายการนี้ถูกผูกไว้แล้ว" };
  const order = await db.coinOrder.findUnique({ where: { id: orderId } });
  if (!order) return { ok: false, error: "ไม่พบคำสั่งซื้อ" };
  if (order.status !== "pending") return { ok: false, error: "คำสั่งซื้อนี้ถูกตรวจแล้ว" };
  const now = new Date();
  const up = await db.coinOrder.updateMany({
    where: { id: order.id, status: "pending" },
    data: { status: "approved", decidedAt: now, grantedAt: now },
  });
  if (up.count !== 1) return { ok: false, error: "อนุมัติไม่สำเร็จ (มีคนตรวจพร้อมกัน)" };
  await db.$transaction([
    db.easyDonateDonation.update({ where: { id: dn.id }, data: { matchedOrderId: order.id, matchedAt: now } }),
    db.grant.create({
      data: {
        cid: order.cid,
        amount: order.coins,
        note: `💠 ซื้อเหรียญ ${order.coins} เหรียญ (EasyDonate · สั่งซื้อ #${order.id})`,
        createdBy: `ed-manual:${dn.extId}`,
      },
    }),
  ]);
  await audit(
    "easydonate.bind",
    `ผูกมือ: บริจาค ${dn.extId} (${dn.amount} บาท) → คำสั่งซื้อ #${order.id} · ${order.name || order.cid} · +${order.coins} เหรียญ`
  );
  return { ok: true };
}
