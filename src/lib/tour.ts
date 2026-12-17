import { db } from "@/lib/db";

/* ═══ v9.20 — ตรรกะทัวร์นาเมนต์ออนไลน์ (ใช้ร่วมทุกเส้น /api/tour/*) ═══
   รูปแบบ: สาย 4 ช่อง (2-4 ผู้เล่นจริง ช่องที่เหลือ = รับบาย)
   - แมตช์สด = ห้อง ntfy 4 ตัว (T + สุ่ม 3 ตัว) เกมจะ join เองด้วยระบบออนไลน์เดิม
   - ผลแมตช์ต้องรายงานจากทั้งสองฝั่ง — เห็นตรงกัน → เดินหน้า / ไม่ตรง → เก็บใหม่ (ห้องใหม่)
   - ฝั่งที่หาย (ไม่ยิง state นาน 2 นาที) ถูกตัดสิทธิ์อัตโนมัติ
   - แชมป์รับ 🪙50 ผ่านระบบ Grant (เกมได้รับแน่นอนผ่าน heartbeat) */

export const CID_RE = /^[a-zA-Z0-9-]{4,24}$/;
export const MAX_PLAYERS = 4;
export const OPEN_TTL_MS = 8 * 60_000; // ห้องรอที่ไม่มีคนเริ่ม 8 นาที = เก่า
export const TOUR_TTL_MS = 3 * 60 * 60_000; // ทัวร์อายุ 3 ชม. → GC
export const AFK_MS = 2 * 60_000; // ไม่ยิง state 2 นาที = ตัดสิทธิ์
export const REPORT_SOLO_MS = 90_000; // รายงานเดี่ยวรออีกฝั่ง 90 วิ แล้วตัดสิน
export const CHAMPION_COINS = 50;

export type TourPlayer = { cid: string; name: string; avatar: string; lv: number; seed: number };
export type Report = { cid: string; winner: string; ts: number };

/* ── in-memory: poll ล่าสุดของแต่ละ cid (ตัดสิทธิ์ AFK) + throttle ต่อ IP ── */
const lastPoll = new Map<string, number>();
export function markPoll(cid: string) { lastPoll.set(cid, Date.now()); if (lastPoll.size > 4000) lastPoll.clear(); }
export function pollAge(cid: string): number { const t = lastPoll.get(cid); return t ? Date.now() - t : Infinity; }

const hits = new Map<string, number[]>();
export function throttled(ip: string, max = 90): boolean {
  const now = Date.now();
  const arr = (hits.get(ip) || []).filter(t => now - t < 60_000);
  arr.push(now);
  hits.set(ip, arr);
  if (hits.size > 5000) hits.clear();
  return arr.length > max;
}

/* ── ตรวจข้อมูลเข้า ── */
export function cleanCid(v: unknown): string | null {
  const s = String(v ?? "");
  return CID_RE.test(s) ? s : null;
}
export function cleanProfile(v: Record<string, unknown>): { name: string; avatar: string; lv: number } {
  return {
    name: String(v?.name ?? "").slice(0, 24),
    avatar: String(v?.avatar ?? "").slice(0, 8),
    lv: Math.max(0, Math.min(9999, Math.floor(Number(v?.lv) || 0))),
  };
}
export function parsePlayers(json: string | null): TourPlayer[] {
  try {
    const a = JSON.parse(json || "[]");
    if (!Array.isArray(a)) return [];
    return a.filter((p): p is TourPlayer => !!(p && typeof p.cid === "string" && CID_RE.test(p.cid)));
  } catch { return []; }
}
export function parseReports(json: string | null): Report[] {
  try {
    const a = JSON.parse(json || "[]");
    return Array.isArray(a) ? a.filter((r): r is Report => !!(r && typeof r.cid === "string" && typeof r.winner === "string")) : [];
  } catch { return []; }
}

const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export function genTourId(): string {
  let s = ""; for (let i = 0; i < 6; i++) s += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
  return s;
}
/* รหัสห้อง 4 ตัว ขึ้นต้น T (ผ่าน /^[A-Z0-9]{4}$/ ของ Online.joinCode) */
export function genRoom(): string {
  let s = "T"; for (let i = 0; i < 3; i++) s += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
  return s;
}

/* ── GC: ลบทัวร์เก่าทิ้ง ── */
export async function gcTours(): Promise<void> {
  const cut = new Date(Date.now() - TOUR_TTL_MS);
  const olds = await db.tour.findMany({ where: { updatedAt: { lt: cut } }, select: { id: true } });
  if (!olds.length) return;
  await db.tourMatch.deleteMany({ where: { tourId: { in: olds.map(t => t.id) } } });
  await db.tour.deleteMany({ where: { id: { in: olds.map(t => t.id) } } });
}

/* ── หาห้องรอที่ยังไม่เต็ม (อายุไม่เกิน OPEN_TTL) ── */
export async function findOpenTour() {
  const cut = new Date(Date.now() - OPEN_TTL_MS);
  const tours = await db.tour.findMany({
    where: { status: "open", updatedAt: { gte: cut } },
    orderBy: { createdAt: "asc" }, take: 10,
  });
  for (const t of tours) {
    if (parsePlayers(t.players).length < MAX_PLAYERS) return t;
  }
  return null;
}

/* ── สร้างแมตช์ของรอบถัดไปจากรายชื่อผู้ชนะ (ลำดับ mslot) ──
   ผู้เล่นเหลือ ≤1 = จบทัวร์ (แชมป์ + รางวัล) */
export async function advanceRound(tourId: string, winners: { cid: string; name: string | null; avatar: string | null }[]): Promise<void> {
  if (winners.length <= 1) {
    const w = winners[0];
    await db.tour.update({ where: { id: tourId }, data: { status: "done", winnerCid: w ? w.cid : null } });
    if (w) {
      const dupe = await db.grant.findFirst({ where: { cid: w.cid, note: { contains: "แชมป์ทัวร์" }, createdAt: { gte: new Date(Date.now() - 60_000) } } });
      if (!dupe) await db.grant.create({ data: { cid: w.cid, amount: CHAMPION_COINS, note: "🏆 แชมป์ทัวร์ออนไลน์", createdBy: "tournament" } });
    }
    return;
  }
  const round = (await db.tourMatch.aggregate({ where: { tourId }, _max: { round: true } }))._max.round || 0;
  const next = round + 1;
  for (let i = 0; i < winners.length; i += 2) {
    const a = winners[i], b = winners[i + 1] || null;
    await db.tourMatch.create({
      data: {
        tourId, round: next, mslot: i / 2,
        cidA: a.cid, nameA: a.name, avA: a.avatar,
        cidB: b ? b.cid : null, nameB: b ? b.name : null, avB: b ? b.avatar : null,
        room: b ? genRoom() : null,
        winnerCid: b ? null : a.cid, /* รับบายผ่านเลย */
      },
    });
  }
}

/* ── ตรวจว่ารอบปัจจุบันจบหมดแล้ว → เดินสาย / ประกาศแชมป์ ── */
export async function maybeAdvance(tourId: string): Promise<void> {
  const tour = await db.tour.findUnique({ where: { id: tourId } });
  if (!tour || tour.status !== "running") return;
  const matches = await db.tourMatch.findMany({ where: { tourId }, orderBy: [{ round: "asc" }, { mslot: "asc" }] });
  if (!matches.length) return;
  const maxR = Math.max(...matches.map(m => m.round));
  const cur = matches.filter(m => m.round === maxR);
  if (cur.some(m => !m.winnerCid)) return; /* ยังมีแมตช์ไม่จบ */
  const winners = cur.map(m => {
    const w = m.winnerCid === m.cidA ? { cid: m.cidA, name: m.nameA, avatar: m.avA }
      : { cid: m.winnerCid || "", name: m.nameB, avatar: m.avB };
    return w;
  }).filter(w => w.cid);
  await advanceRound(tourId, winners);
}

/* ── ตัดสิทธิ์อัตโนมัติ: ฝั่งที่หายนานเกิน AFK ในแมตช์สด ── */
export async function autoResolve(tourId: string): Promise<void> {
  const tour = await db.tour.findUnique({ where: { id: tourId } });
  if (!tour || tour.status !== "running") return;
  const matches = await db.tourMatch.findMany({ where: { tourId, winnerCid: null } });
  const now = Date.now();
  for (const m of matches) {
    if (!m.cidB) { /* รับบายค้าง (สร้างแล้วยังไม่ผ่าน) */
      await db.tourMatch.update({ where: { id: m.id }, data: { winnerCid: m.cidA } });
      await maybeAdvance(tourId); continue;
    }
    /* รายงานเดี่ยวนานเกินไป → ตัดสินตามผู้รายงาน */
    const reps = parseReports(m.reports);
    if (reps.length === 1 && now - reps[0].ts > REPORT_SOLO_MS) {
      await db.tourMatch.update({ where: { id: m.id }, data: { winnerCid: reps[0].winner, reports: JSON.stringify(reps) } });
      await maybeAdvance(tourId); continue;
    }
    /* AFK: ฝั่งไหนไม่ยิง state นาน 2 นาที → แพ้ (ผู้ชนะคืออีกฝั่ง) */
    const ageA = pollAge(m.cidA), ageB = pollAge(m.cidB);
    if (ageA > AFK_MS && ageB <= AFK_MS) {
      await db.tourMatch.update({ where: { id: m.id }, data: { winnerCid: m.cidB } });
      await maybeAdvance(tourId);
    } else if (ageB > AFK_MS && ageA <= AFK_MS) {
      await db.tourMatch.update({ where: { id: m.id }, data: { winnerCid: m.cidA } });
      await maybeAdvance(tourId);
    }
  }
}

/* ── สร้างรอบแรกเมื่อเริ่มทัวร์ ── */
export async function startTour(tourId: string): Promise<{ ok: boolean; err?: string }> {
  const tour = await db.tour.findUnique({ where: { id: tourId } });
  if (!tour) return { ok: false, err: "ไม่พบทัวร์" };
  if (tour.status !== "open") return { ok: true }; /* เริ่มไปแล้ว — ถือว่าสำเร็จ */
  const players = parsePlayers(tour.players);
  if (players.length < 2) return { ok: false, err: "ต้องมีผู้เล่นอย่างน้อย 2 คน" };
  await db.tour.update({ where: { id: tourId }, data: { status: "running" } });
  const pairs: [TourPlayer | null, TourPlayer | null][] = [];
  for (let i = 0; i < MAX_PLAYERS; i += 2) {
    pairs.push([players[i] || null, players[i + 1] || null]);
  }
  let ms = 0;
  for (const [a, b] of pairs) {
    if (!a && !b) continue;
    await db.tourMatch.create({
      data: {
        tourId, round: 1, mslot: ms++,
        cidA: (a || b)!.cid, nameA: (a || b)!.name, avA: (a || b)!.avatar,
        cidB: a && b ? b.cid : null, nameB: a && b ? b.name : null, avB: a && b ? b.avatar : null,
        room: a && b ? genRoom() : null,
        winnerCid: a && b ? null : (a || b)!.cid, /* คนเดียว = รับบาย */
      },
    });
  }
  return { ok: true };
}

/* ── ภาพรวมสายสำหรับส่งกลับเกม ── */
export type BracketMatch = {
  round: number; mslot: number;
  a: { cid: string; name: string | null; avatar: string | null } | null;
  b: { cid: string; name: string | null; avatar: string | null } | null;
  winner: string | null; room: string | null; bye: boolean;
};
export async function bracketOf(tourId: string): Promise<BracketMatch[]> {
  const ms = await db.tourMatch.findMany({ where: { tourId }, orderBy: [{ round: "asc" }, { mslot: "asc" }] });
  return ms.map(m => ({
    round: m.round, mslot: m.mslot,
    a: m.cidA ? { cid: m.cidA, name: m.nameA, avatar: m.avA } : null,
    b: m.cidB ? { cid: m.cidB, name: m.nameB, avatar: m.avB } : null,
    winner: m.winnerCid, room: m.room, bye: !m.cidB,
  }));
}
