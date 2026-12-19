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

/* ═══ v9.34 — เลือกจำนวนเหรียญเอง (custom) ═══
   ผู้เล่นกรอกจำนวนเหรียญได้อิสระ ≥ 50 เหรียญ — ราคาคิดอัตโนมัติ:
   rate มาตรฐาน 10 เหรียญ / 1 บาท (โบนัสสงวนไว้ให้แพ็กเกจ) · ชาร์จขั้นต่ำ 10 บาท
   (EasyDonate รับขั้นต่ำ 10 บาท) · เพดาน 100,000 เหรียญกันสแปม
   ตัวอย่าง: 50→10฿ · 100→10฿ · 150→15฿ · 500→50฿ · 1,200→120฿ (แพ็กเกจ p99=99฿ ยังถูกกว่า) */
export const CUSTOM_MIN_COINS = 50;
export const CUSTOM_MAX_COINS = 100_000;
export const CUSTOM_RATE = 10;          // เหรียญต่อบาท
export const CUSTOM_MIN_THB = 10;       // ชาร์จขั้นต่ำ (ขั้นต่ำแพลตฟอร์ม EasyDonate)

export function priceForCoins(coins: number): number {
  const c = Math.max(0, Math.floor(Number(coins) || 0));
  return Math.max(CUSTOM_MIN_THB, Math.ceil(c / CUSTOM_RATE));
}

export function isCustomCoinsValid(coins: number): boolean {
  return Number.isInteger(coins) && coins >= CUSTOM_MIN_COINS && coins <= CUSTOM_MAX_COINS;
}

/* จำกัดขนาดสลิป (data URL) — เกมย่อเป็น JPEG ≤ 900px ก่อนส่งเสมอ */
export const SLIP_MAX_CHARS = 900_000; // ~675KB ไบนารี
export const SLIP_PREFIX_RE = /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/;
