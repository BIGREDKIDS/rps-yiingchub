/* ═══ v9.23 — ระบบซื้อเหรียญ: แพ็กเกจกลาง (เกม + API + แดชบอร์ด ใช้แหล่งเดียวกัน) ═══
   ผู้เล่นจ่ายผ่าน QR PromptPay → แนบสลิป → แอดมินตรวจในแดชบอร์ด → อนุมัติ = ส่งเหรียญ
   (เหรียญส่งผ่านระบบ Grant เดิม — เกมได้รับใน heartbeat ≤45 วิ พร้อมแจ้งเตือน) */

export type TopupPkg = {
  id: string;      // รหัสอ้างอิง ส่งไป-กลับจากเกม
  thb: number;     // ราคา (บาท)
  coins: number;   // เหรียญที่ได้รับ
  bonus?: number;  // % โบนัส (แสดงป้ายในเกม)
};

export const TOPUP_PACKAGES: TopupPkg[] = [
  { id: "p49",  thb: 49,  coins: 500 },
  { id: "p99",  thb: 99,  coins: 1200, bonus: 20 },
  { id: "p199", thb: 199, coins: 2600, bonus: 30 },
  { id: "p399", thb: 399, coins: 5600, bonus: 40 },
];

export function findPkg(id: string): TopupPkg | null {
  return TOPUP_PACKAGES.find(p => p.id === id) || null;
}

/* ═══ v9.35 — เลือกจำนวนเหรียญเอง (custom) — ราคาอิงแพ็กเกจเดิมให้บาลานซ์กัน ═══
   ผู้เล่นกรอกจำนวนเหรียญได้อิสระ ≥ 50 เหรียญ — ราคาคิดจาก "จุดราคาแพ็กเกจจริงทุกแพ็กเกจ"
   (piecewise-linear ผ่าน [coins,thb] ของแพ็กเกจ): กรอกตรงจำนวนแพ็กเกจ = จ่ายเท่าราคาแพ็กเกจนั้นพอดี
   ช่วงระหว่างแพ็กเกจ = อัตราเฉลี่ยสมดุล · ต่ำกว่าแพ็กเกจแรก = อัตราของแพ็กเกจแรก
   · ชาร์จขั้นต่ำ 10 บาท (ขั้นต่ำแพลตฟอร์ม EasyDonate) · เพดาน 100,000 เหรียญกันสแปม
   ตัวอย่าง: 50→10฿ · 150→15฿ · 500→49฿ (เท่า p49) · 800→71฿ · 1,200→99฿ (เท่า p99)
   · 2,000→157฿ · 5,600→399฿ (เท่า p399) · 10,000→693฿
   เปลี่ยนราคาแพ็กเกจที่ TOPUP_PACKAGES ด้านบนแล้วราคา custom ปรับตามเอง */
export const CUSTOM_MIN_COINS = 50;
export const CUSTOM_MAX_COINS = 100_000;
export const CUSTOM_MIN_THB = 10;       // ชาร์จขั้นต่ำ (ขั้นต่ำแพลตฟอร์ม EasyDonate)

/* จุดราคาอ้างอิง [coins, thb] — ส่งให้เกมผ่าน /api/config (topup.anchors) เพื่อคิดสูตรเดียวกันทั้งสองฝั่ง */
export const CUSTOM_ANCHORS: Array<readonly [number, number]> =
  TOPUP_PACKAGES.map(p => [p.coins, p.thb] as const);

export function priceForCoins(coins: number): number {
  const c = Math.max(0, Math.floor(Number(coins) || 0));
  if (c <= 0) return CUSTOM_MIN_THB;
  const A = CUSTOM_ANCHORS;
  if (c <= A[0][0]) {          // ต่ำกว่าแพ็กเกจแรก: ใช้อัตราของแพ็กเกจแรก + ชาร์จขั้นต่ำ
    return Math.max(CUSTOM_MIN_THB, Math.ceil(c * A[0][1] / A[0][0]));
  }
  for (let i = 0; i < A.length - 1; i++) {   // ระหว่างจุดราคาแพ็กเกจ: อัตราเฉลี่ยสมดุล
    const [c0, t0] = A[i]; const [c1, t1] = A[i + 1];
    if (c <= c1) return Math.max(1, Math.ceil(t0 + (c - c0) * (t1 - t0) / (c1 - c0)));
  }
  const n = A.length;                        // เกินแพ็กเกจสุดท้าย: ต่อความชันช่วงสุดท้าย
  const [c0, t0] = A[n - 2]; const [c1, t1] = A[n - 1];
  return Math.max(1, Math.ceil(t1 + (c - c1) * (t1 - t0) / (c1 - c0)));
}

export function isCustomCoinsValid(coins: number): boolean {
  return Number.isInteger(coins) && coins >= CUSTOM_MIN_COINS && coins <= CUSTOM_MAX_COINS;
}

/* จำกัดขนาดสลิป (data URL) — เกมย่อเป็น JPEG ≤ 900px ก่อนส่งเสมอ */
export const SLIP_MAX_CHARS = 900_000; // ~675KB ไบนารี
export const SLIP_PREFIX_RE = /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/;
