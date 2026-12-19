'use client'

import { useCallback, useEffect, useRef, useState } from "react"
import { toast, Toaster } from "sonner"
import {
  ShieldCheck, RefreshCw, LogOut, KeyRound, Rocket, Send, Users, Swords,
  Activity, Trash2, ExternalLink, Loader2, FileCheck2, FileWarning,
  Globe, Package, Radio, ScrollText, Database, Trophy,
  Wifi, Coins, Store, Megaphone, Plus, CircleDollarSign, ReceiptText, Clock3, TrendingUp,
  LayoutDashboard, Eye, EyeOff, FerrisWheel, Zap, ArrowUp, ArrowDown, Copy,
  Search, ClipboardList, CheckCircle2, Bell, Wallet, CalendarCheck2, HeartHandshake,
} from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Tabs, TabsContent } from "@/components/ui/tabs"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"

/* คอนเทนเนอร์เลื่อนภายใน — native overflow (clip การันตี) + scrollbar บางโทนมืด */
const SCROLL_CLS = "overflow-y-auto [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-slate-700 [&::-webkit-scrollbar-track]:bg-transparent"
/* v9.30 — ชิปเมนูมือถือเลื่อนแนวนอน (ซ่อน scrollbar) */
const SCROLL_X = "overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"

/* ═══ แดชบอร์ดแอดมิน — เป่ายิ้งฉุบ (Task 25 + 26) · ดีไซน์ v2 Task 27 ═══
   โครง: sidebar กลุ่มเมนู (เดสก์ท็อป) + เมนูชิป (มือถือ) · การ์ดสถิติลำดับชั้นชัด
   ตารางลายม้าลาย+หัวค้าง · หัวข้อส่วนทุกแท็บ · โทนสีมาตรฐาน violet/emerald/amber/rose/fuchsia */

type Overview = {
  manifest: { version: string; notes: string } | null
  gameApp: string | null
  apk: { size: number; md5: string; mtime: string } | null
  puburl: string
  lastPtr: string | null
  files: { name: string; size: number; md5: string; mtime: string; matchSource: boolean | null }[]
  allSynced: boolean
  playersToday: number
  matchesToday: number
  totalEvents: number
  adminSessions: number
  onlineNow: number
  playersTotal: number
  announce: { id: string; text: string } | null
  serverTime: string
}
type Analytics = {
  days: number
  series: { d: string; players: number; matches: number }[]
  totalPlayers: number
  totalMatches: number
  winRate: number | null
  modes: { mode: string; n: number }[]
  results: { win: number; lose: number; draw: number }
  clientVersions: { v: string; players: number }[]
  testEvents: number
  recent: { id: number; cid: string; v: string; t: string; mode: string | null; res: string | null; createdAt: string }[]
}
type Ota = {
  manifest: { version: string; notes: string; html: { url: string }; apk: { url: string } } | null
  puburl: string; ptrTopic: string; lastPtr: string | null
  history: { id: number; action: string; detail: string | null; createdAt: string }[]
}
type Audit = { rows: { id: number; action: string; detail: string | null; ip: string | null; createdAt: string }[] }
type Players = {
  onlineNow: number
  total: number
  active24h: number
  players: {
    cid: string; name: string | null; avatar: string | null
    coins: number | null; level: number | null; wins: number | null; matches: number | null
    version: string | null; shell: string | null; mode: string | null
    firstSeen: string; lastSeen: string; online: boolean
  }[]
}
type ShopItem = { sec: "av" | "ti" | "bo"; e?: string; id?: string; p: number; nm: { en: string; th: string } }
/* ═══ v9.20 — กงล้อนำโชค ═══ */
type WheelSeg = { c: string; lb: string; coins: number; xp: number; w: number }
type WheelOv = { segs: WheelSeg[]; cost: number }
/* v9.21 — สถิติการหมุนจริงจาก beacon wheel_spin */
type WheelRecent = { cid: string; v: string; res: string; mode: string; at: string }
type WheelStat = { n24: number; coins24: number; xp24: number; free24: number; nAll: number; recent: WheelRecent[] }
/* ═══ v9.23 — คำสั่งซื้อเหรียญ (PromptPay + สลิป) ═══ */
type OrderRow = {
  id: number; cid: string; name: string | null; pkg: string; coins: number; priceThb: number
  status: "pending" | "approved" | "rejected"; adminNote: string | null
  payVia: string
  shell: string | null
  createdAt: string; decidedAt: string | null; grantedAt: string | null
}
/* v9.30 — ฟิลเตอร์สถานะคำสั่งซื้อ */
type OrderFilter = "all" | "pending" | "approved" | "rejected"
type TopupPkgT = { id: string; thb: number; coins: number; bonus?: number }
type OrdersData = {
  stats: {
    pending: number; approvedAll: number; revenueAll: number; coinsSold: number
    approvedToday: number; revenueToday: number; oldestPending: string | null; pkgs: TopupPkgT[]
  }
  orders: OrderRow[]
}
/* ═══ v9.32 — รายงานรายได้รายเดือน ═══ */
type RevMonth = { m: string; revenue: number; coins: number; n: number; buyers: number }
type RevenueData = {
  months: RevMonth[]
  daily30: { d: string; revenue: number }[]
  totals: { revenue: number; coins: number; n: number; buyers: number }
  tops: { cid: string; name: string | null; revenue: number; coins: number; n: number }[]
  pkgs: { pkg: string; label: string; revenue: number; coins: number; n: number }[]
  thisMonth: RevMonth
  prevMonth: RevMonth | null
  /* v9.33 — แยกช่องทาง QR PromptPay vs EasyDonate */
  channels: { qr: { n: number; revenue: number; coins: number }; easydonate: { n: number; revenue: number; coins: number }; months: { m: string; qr: number; ed: number }[] }
  ed: { donations: number; sum: number; matched: number; unmatched: number }
}

/* ═══ v9.33 — ช่องทาง EasyDonate ═══ */
type EdDonationRow = {
  id: number; extId: string; name: string | null; amount: number; currency: string
  channel: string | null; message: string | null
  donatedAt: string | null; syncedAt: string; matchedOrderId: number | null
}
type EdStatus = {
  configured: boolean
  hint?: string
  connected?: boolean
  key?: string | null
  account?: { id: string; username: string; displayName: string | null } | null
  donateUrl?: string | null
  lastError?: string | null
  sync?: { ok: boolean; error: string | null; fetched: number; inserted: number; matched: number } | null
  totals?: { donations: number; sum: number; matched: number; matchedSum: number; unmatched: number; pendingOrders: number }
  recent?: EdDonationRow[]
}

type IconType = React.ComponentType<{ className?: string }>
type Tone = "violet" | "emerald" | "amber" | "rose" | "fuchsia" | "slate"

/* ═══ v9.29 — เทียบเวอร์ชันแบบตัวเลข (9.27.1 < 9.28.0 · ห้ามเทียบ string เพราะ 9.9 > 9.28 ทางสายอักษร) ═══ */
const CUR_SHELL = "9.28.0" /* เชลล์ต่ำสุดที่แนบสลิป/บันทึก QR ใช้ได้ครบ */
function cmpVer(a: string, b: string): number {
  const pa = a.split(".").map(n => parseInt(n, 10) || 0)
  const pb = b.split(".").map(n => parseInt(n, 10) || 0)
  for (let i = 0; i < 3; i++) { if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) - (pb[i] || 0) }
  return 0
}

const MODE_TH: Record<string, string> = {
  classic: "คลาสสิก", five: "ดวล 5 ท่า", rivals: "คู่แข่ง", boss: "บอสประจำวัน",
  survival: "เอาชีวิตรอด", online: "ออนไลน์", tournament: "ทัวร์นาเมนต์", duel: "ท้าดวล",
}
const ACTION_TH: Record<string, string> = {
  "login.ok": "เข้าสู่ระบบ", "login.fail": "ล็อกอินไม่สำเร็จ", logout: "ออกจากระบบ",
  "publish.pointer": "ประกาศ pointer", "publish.pointer.fail": "ประกาศ pointer ล้มเหลว",
  "publish.deploy": "deploy เต็มรูปแบบ", "publish.deploy.fail": "deploy ล้มเหลว",
  "password.change": "เปลี่ยนรหัสผ่าน", "password.fail": "เปลี่ยนรหัสผ่านไม่สำเร็จ",
  "telemetry.clearTest": "ล้างข้อมูลทดสอบ",
  "grant.coins": "ให้เหรียญผู้เล่น", "shop.update": "แก้ไขร้านค้า", "shop.reset": "ร้านค้ากลับค่าเริ่มต้น",
  "wheel.update": "แก้ไขกงล้อ", "wheel.reset": "กงล้อกลับค่าเริ่มต้น",
  "announce.send": "ส่งประกาศ", "announce.clear": "ล้างประกาศ",
  "order.approve": "อนุมัติคำสั่งซื้อ", "order.reject": "ปฏิเสธคำสั่งซื้อ",
  "order.delete": "ลบคำสั่งซื้อ/สลิป", "player.delete": "ลบผู้เล่น",
  "easydonate.auto_approve": "ED จับคู่อัตโนมัติ", "easydonate.bind": "ED ผูกรายการชำระเงินด้วยมือ",
}

/* เมนูหลัก — จัดกลุ่มตามหน้าที่ (ชื่อกลุ่มต้องไม่ซ้ำกับชื่อเมนู เพื่อไม่ให้ selector ชนกัน) */
const NAV: { group: string; items: { k: string; label: string; icon: IconType }[] }[] = [
  { group: "ภาพรวมระบบ", items: [{ k: "ov", label: "ภาพรวม", icon: LayoutDashboard }] },
  { group: "ชุมชน & กิจกรรม", items: [
    { k: "online", label: "ออนไลน์", icon: Wifi },
    { k: "players", label: "สถิติผู้เล่น", icon: Users },
    { k: "orders", label: "คำสั่งซื้อ", icon: ReceiptText },
    { k: "revenue", label: "รายงานรายได้", icon: TrendingUp },
    { k: "easydonate", label: "EasyDonate", icon: HeartHandshake },
  ] },
  { group: "ควบคุมเกม", items: [
    { k: "shop", label: "ร้านค้า", icon: Store },
    { k: "wheel", label: "กงล้อนำโชค", icon: FerrisWheel },
  ] },
  { group: "ระบบเซิร์ฟเวอร์", items: [
    { k: "ota", label: "อัปเดต OTA", icon: Rocket },
    { k: "files", label: "ไฟล์เซิร์ฟเวอร์", icon: Database },
    { k: "audit", label: "บันทึกกิจกรรม", icon: ScrollText },
  ] },
]
const CUR: Record<string, { title: string; desc: string }> = {
  ov: { title: "ภาพรวม", desc: "สถานะระบบ การเผยแพร่ และประกาศถึงผู้เล่น" },
  online: { title: "ผู้เล่นออนไลน์", desc: "เห็นใครกำลังเล่นแบบเรียลไทม์" },
  players: { title: "สถิติผู้เล่น", desc: "การใช้งานและแนวโน้ม 14 วันล่าสุด" },
  shop: { title: "ร้านค้าในเกม", desc: "จัดการสินค้าและราคา ส่งถึงผู้เล่นทุกเครื่อง" },
  wheel: { title: "กงล้อนำโชค", desc: "แก้ไข เพิ่ม ลบช่องรางวัล และน้ำหนักโอกาส ส่งถึงผู้เล่นทุกเครื่อง" },
  orders: { title: "คำสั่งซื้อเหรียญ", desc: "ตรวจสลิป PromptPay และส่งเหรียญให้ผู้เล่น" },
  revenue: { title: "รายงานรายได้รายเดือน", desc: "รายได้จากการอนุมัติสลิป แยกตามเดือน ผู้ซื้อ และแพ็กเกจ" },
  easydonate: { title: "EasyDonate", desc: "ช่องทางชำระเงินอัตโนมัติ — ซิงก์รายการจาก easydonate.app จับคู่ส่งเหรียญเอง" },
  ota: { title: "อัปเดต OTA", desc: "เวอร์ชันที่เสิร์ฟและประวัติการเผยแพร่" },
  files: { title: "ไฟล์เซิร์ฟเวอร์", desc: "เทียบไฟล์ที่เสิร์ฟกับต้นทางในเครื่อง" },
  audit: { title: "บันทึกกิจกรรม", desc: "ประวัติการใช้งานของแอดมินทั้งหมด" },
}
const TONE: Record<Tone, string> = {
  violet: "bg-violet-500/10 text-violet-300 ring-violet-500/25",
  emerald: "bg-emerald-500/10 text-emerald-300 ring-emerald-500/25",
  amber: "bg-amber-500/10 text-amber-300 ring-amber-500/25",
  rose: "bg-rose-500/10 text-rose-300 ring-rose-500/25",
  fuchsia: "bg-fuchsia-500/10 text-fuchsia-300 ring-fuchsia-500/25",
  slate: "bg-slate-500/10 text-slate-300 ring-slate-500/25",
}
const BTN_GRAD = "bg-gradient-to-r from-violet-600 to-fuchsia-600 hover:from-violet-500 hover:to-fuchsia-500 text-white shadow-md shadow-violet-950/30"

function fmtSize(n: number): string {
  if (n >= 1048576) return (n / 1048576).toFixed(2) + " MB"
  if (n >= 1024) return (n / 1024).toFixed(1) + " KB"
  return n + " B"
}
function fmtTime(iso: string | null): string {
  if (!iso) return "—"
  try {
    return new Date(iso).toLocaleString("th-TH", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })
  } catch { return iso }
}
function dayShort(iso: string): string {
  try { return new Date(iso + "T00:00:00").toLocaleDateString("th-TH", { day: "2-digit", month: "short" }) } catch { return iso }
}
/* v9.32 — ป้ายเดือนไทย จาก key "2026-12" → "ธ.ค. 69" · เทียบยอดเดือนเป็นเปอร์เซ็นต์ */
function monthLabel(m: string): string {
  try { return new Date(m + "-01T00:00:00").toLocaleDateString("th-TH", { month: "short", year: "2-digit" }) } catch { return m }
}
function pctText(cur: number, prev: number): string {
  if (prev <= 0) return cur > 0 ? "ใหม่" : "—"
  const pct = Math.round(((cur - prev) / prev) * 100)
  return (pct >= 0 ? "+" : "") + pct + "%"
}
function actionTone(a: string): Tone {
  if (a.includes("fail")) return "rose"
  if (a.includes(".delete")) return "rose"
  if (a.startsWith("login") || a === "logout") return "emerald"
  if (a.startsWith("publish") || a.startsWith("password")) return "violet"
  if (a.startsWith("order.")) return "fuchsia"
  if (a.startsWith("easydonate")) return "emerald"
  return "amber"
}

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const r = await fetch(url, { credentials: "same-origin", ...init })
  if (r.status === 401) throw new Error("AUTH")
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error((j as { error?: string }).error || "ผิดพลาด " + r.status)
  return j as T
}

export default function AdminPage() {
  const [authed, setAuthed] = useState<boolean | null>(null)
  const [tab, setTab] = useState("ov")
  /* v9.34 — เรียลไทม์: ref เก็บแท็บปัจจุบัน (interval อ่านค่าล่าสุด) + เวลาอัปเดตล่าสุดโชว์ badge LIVE */
  const tabRef = useRef(tab)
  const [lastRt, setLastRt] = useState<Date | null>(null)
  const [ov, setOv] = useState<Overview | null>(null)
  const [an, setAn] = useState<Analytics | null>(null)
  const [ota, setOta] = useState<Ota | null>(null)
  const [au, setAu] = useState<Audit | null>(null)
  const [pl, setPl] = useState<Players | null>(null)
  const [sh, setSh] = useState<{ override: ShopItem[] | null } | null>(null)
  const [wh, setWh] = useState<{ override: WheelOv | null; stats?: WheelStat } | null>(null)
  const [od, setOd] = useState<OrdersData | null>(null)
  const [rv, setRv] = useState<RevenueData | null>(null)
  /* v9.33 — สถานะช่องทาง EasyDonate */
  const [ed, setEd] = useState<EdStatus | null>(null)
  /* v9.32 — เป้าหมายลบ (ผู้เล่น / คำสั่งซื้อ) — ยืนยันผ่านกล่องยืนยันทุกครั้ง */
  const [delPlayerTarget, setDelPlayerTarget] = useState<{ cid: string; name: string; online: boolean } | null>(null)
  const [delOrderTarget, setDelOrderTarget] = useState<{ id: number; name: string; status: string; priceThb: number } | null>(null)
  const [slipView, setSlipView] = useState<{ id: number; url: string } | null>(null)
  const slipCache = useRef<Map<number, string>>(new Map())
  /* v9.29 — ปฏิเสธพร้อมเหตุผล: กด "ปฏิเสธ" ที่ไหนก็ได้ → เปิดกล่องเลือกเหตุผลด่วน (ผู้เล่นเห็นในเกมทันที) */
  const [rejTarget, setRejTarget] = useState<{ id: number } | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [showPwd, setShowPwd] = useState(false)
  const [showDeploy, setShowDeploy] = useState(false)
  const [grantTarget, setGrantTarget] = useState<{ cid?: string; bulk?: "online" } | null>(null)
  const [annTxt, setAnnTxt] = useState("")
  const [sync, setSync] = useState("")
  /* v9.30 — ค้นหา/กรองตาราง (ออนไลน์ · คำสั่งซื้อ · บันทึกกิจกรรม) */
  const [qOnline, setQOnline] = useState("")
  const [qOrders, setQOrders] = useState("")
  const [odFilter, setOdFilter] = useState<"all" | "pending" | "approved" | "rejected">("all")
  const [qAudit, setQAudit] = useState("")
  const tick = useRef<ReturnType<typeof setInterval> | null>(null)
  const anaTick = useRef<ReturnType<typeof setInterval> | null>(null)

  const loadOverview = useCallback(async () => {
    try { setOv(await api<Overview>("/api/admin/overview")) } catch (e) { if ((e as Error).message === "AUTH") setAuthed(false) }
  }, [])
  const loadAnalytics = useCallback(async () => {
    try { setAn(await api<Analytics>("/api/admin/analytics?days=14")) } catch (e) { if ((e as Error).message === "AUTH") setAuthed(false) }
  }, [])
  const loadOta = useCallback(async () => {
    try { setOta(await api<Ota>("/api/admin/publish")) } catch (e) { if ((e as Error).message === "AUTH") setAuthed(false) }
  }, [])
  const loadAudit = useCallback(async () => {
    try { setAu(await api<Audit>("/api/admin/audit")) } catch (e) { if ((e as Error).message === "AUTH") setAuthed(false) }
  }, [])
  const loadPlayers = useCallback(async () => {
    try {
      setPl(await api<Players>("/api/admin/players"))
      setSync(new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }))
    } catch (e) { if ((e as Error).message === "AUTH") setAuthed(false) }
  }, [])
  const loadShop = useCallback(async () => {
    try { setSh(await api<{ override: ShopItem[] | null }>("/api/admin/shop")) } catch (e) { if ((e as Error).message === "AUTH") setAuthed(false) }
  }, [])
  const loadWheel = useCallback(async () => {
    try { setWh(await api<{ override: WheelOv | null; stats: WheelStat }>("/api/admin/wheel")) } catch (e) { if ((e as Error).message === "AUTH") setAuthed(false) }
  }, [])
  const loadOrders = useCallback(async () => {
    try { setOd(await api<OrdersData>("/api/admin/orders")) } catch (e) { if ((e as Error).message === "AUTH") setAuthed(false) }
  }, [])
  const loadRevenue = useCallback(async () => {
    try { setRv(await api<RevenueData>("/api/admin/revenue")) } catch (e) { if ((e as Error).message === "AUTH") setAuthed(false) }
  }, [])
  /* v9.33 — สถานะ EasyDonate (เข้าแท็บครั้งแรกเซิร์ฟเวอร์จะยิง auto-sync ให้เอง) */
  const loadEd = useCallback(async () => {
    try { setEd(await api<EdStatus>("/api/easydonate/status")) } catch (e) { if ((e as Error).message === "AUTH") setAuthed(false) }
  }, [])

  /* ═══ v9.32 — แจ้งเตือนสลิปรอตรวจแบบเรียลไทม์ ═══
     โพล /api/admin/pending-count ทุก 10 วิ (endpoint count เดียว เบามาก) —
     จำนวน “เพิ่มขึ้น” = เสียงสัญญาณ + toast + แจ้งเตือนเดสก์ท็อป + ดึงรายการสลิปใหม่
     ชื่อแท็บเบราว์เซอร์โชว์ (N) ตลอด ทำให้เห็นงานค้างแม้สลับไปแท็บอื่น */
  const lastPend = useRef<number | null>(null)
  const pendTick = useRef<ReturnType<typeof setInterval> | null>(null)
  const beep = useCallback(() => {
    try {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!AC) return
      const ac = new AC()
      const play = (f: number, t0: number) => {
        const o = ac.createOscillator(); const gn = ac.createGain()
        o.connect(gn); gn.connect(ac.destination)
        o.type = "sine"; o.frequency.value = f
        gn.gain.setValueAtTime(0.0001, ac.currentTime + t0)
        gn.gain.exponentialRampToValueAtTime(0.22, ac.currentTime + t0 + 0.03)
        gn.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + t0 + 0.35)
        o.start(ac.currentTime + t0); o.stop(ac.currentTime + t0 + 0.4)
      }
      play(880, 0); play(1174.7, 0.22) /* A5 → D6 เสียง “ตึง-ติ๊ง” สองจังหวะ */
      setTimeout(() => void ac.close().catch(() => {}), 1200)
    } catch { /* เครื่องไม่รองรับเสียง — ข้าม */ }
  }, [])
  const loadPend = useCallback(async (notify: boolean) => {
    try {
      const j = await api<{ pending: number }>("/api/admin/pending-count")
      const prev = lastPend.current
      lastPend.current = j.pending
      if (notify && prev !== null && j.pending > prev) {
        beep()
        toast.warning("มีสลิปรอตรวจใหม่! (" + j.pending + " รายการ)", {
          description: "ผู้เล่นโอนเงินและแนบสลิปแล้ว — เปิดแท็บคำสั่งซื้อเพื่อตรวจสลิป",
          icon: <Bell className="h-4 w-4 text-amber-400" aria-hidden />,
        })
        try {
          if (typeof Notification !== "undefined" && Notification.permission === "granted") {
            new Notification("เป่ายิ้งฉุบ — มีสลิปรอตรวจ", { body: "มี " + j.pending + " รายการรอตรวจสลิปพร้อมเพย์" })
          }
        } catch { /* ignore */ }
        void loadOrders()
      }
    } catch { /* โพลล้มเหลวได้ — เงียบ ไม่รบกวน */ }
  }, [beep, loadOrders])

  async function openSlip(o: OrderRow) {
    const cached = slipCache.current.get(o.id)
    if (cached) { setSlipView({ id: o.id, url: cached }); return }
    setBusy("slip" + o.id)
    try {
      const j = await api<{ id: number; slip: string }>("/api/admin/orders?slip=" + o.id)
      slipCache.current.set(o.id, j.slip)
      setSlipView({ id: o.id, url: j.slip })
    } catch (e) {
      toast.error((e as Error).message === "AUTH" ? "หมดเซสชัน กรุณาเข้าสู่ระบบใหม่" : "โหลดสลิปไม่สำเร็จ")
    } finally { setBusy(null) }
  }

  async function decideOrder(id: number, action: "approve" | "reject", note?: string) {
    setBusy("od" + id)
    try {
      await api("/api/admin/orders", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, action, note: note || undefined }) })
      toast.success(action === "approve" ? "อนุมัติแล้ว — เหรียญกำลังส่งถึงผู้เล่น (≤45 วิ)" : "ปฏิเสธคำสั่งซื้อ #" + id + " แล้ว — ผู้เล่นเห็นเหตุผลในเกมทันที")
      setSlipView(null)
      void loadOrders(); void loadAudit()
    } catch (e) {
      toast.error((e as Error).message === "AUTH" ? "หมดเซสชัน กรุณาเข้าสู่ระบบใหม่" : "ทำรายการไม่สำเร็จ")
    } finally { setBusy(null) }
  }

  /* v9.32 — ลบคำสั่งซื้อ/สลิป (ผ่านกล่องยืนยันเสมอ) */
  async function deleteOrder() {
    const t = delOrderTarget
    if (!t) return
    setBusy("delod")
    try {
      await api("/api/admin/orders", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: t.id }) })
      toast.success("ลบคำสั่งซื้อ #" + t.id + " แล้ว", { description: "ลบสลิปและบันทึกออกจากรายการถาวร (เข้าบันทึกกิจกรรมแล้ว)" })
      slipCache.current.delete(t.id)
      setDelOrderTarget(null)
      void loadOrders(); void loadAudit()
    } catch (e) {
      toast.error((e as Error).message === "AUTH" ? "หมดเซสชัน กรุณาเข้าสู่ระบบใหม่" : "ลบคำสั่งซื้อไม่สำเร็จ")
    } finally { setBusy(null) }
  }

  /* v9.32 — ลบผู้เล่น (โปรไฟล์ + telemetry + การส่งเหรียญค้าง · คงคำสั่งซื้อไว้) */
  async function deletePlayer() {
    const t = delPlayerTarget
    if (!t) return
    setBusy("delpl")
    try {
      const j = await api<{ deletedTelemetry: number; cancelledGrants: number }>("/api/admin/players", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ cid: t.cid }) })
      toast.success("ลบผู้เล่น " + t.name + " แล้ว", { description: "ลบ telemetry " + j.deletedTelemetry + " เหตุการณ์ · ยกเลิกการส่งเหรียญค้าง " + j.cancelledGrants + " รายการ" })
      setDelPlayerTarget(null)
      void loadPlayers(); void loadAudit(); void loadOverview()
    } catch (e) {
      toast.error((e as Error).message === "AUTH" ? "หมดเซสชัน กรุณาเข้าสู่ระบบใหม่" : "ลบผู้เล่นไม่สำเร็จ")
    } finally { setBusy(null) }
  }

  /* ═══ v9.33 — EasyDonate: สั่งซิงก์ทันที + ผูกรายการชำระเงินกับออเดอร์ด้วยมือ ═══ */
  async function syncEdNow() {
    setBusy("edsync")
    try {
      const j = await api<{ ok: boolean; error: string | null; fetched: number; inserted: number; matched: { orderId: number }[]; pendingLeft: number }>("/api/easydonate/sync", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: "{}",
      })
      if (j.ok) toast.success("ซิงก์ EasyDonate แล้ว", { description: "ดึง " + j.fetched + " รายการ · เพิ่มใหม่ " + j.inserted + " · จับคู่สำเร็จ " + j.matched.length + " · ค้างรอ " + j.pendingLeft })
      else toast.error("ซิงก์ไม่สำเร็จ: " + (j.error || "ไม่ทราบสาเหตุ"))
      void loadEd(); void loadOrders(); void loadAudit()
    } catch (e) {
      toast.error((e as Error).message === "AUTH" ? "หมดเซสชัน กรุณาเข้าสู่ระบบใหม่" : "ซิงก์ไม่สำเร็จ: " + (e as Error).message)
    } finally { setBusy(null) }
  }
  async function bindEd(d: EdDonationRow, orderId: number) {
    setBusy("edbind" + d.id)
    try {
      await api("/api/easydonate/sync", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ bind: { donationId: d.id, orderId } }) })
      toast.success("ผูกรายการชำระเงินกับคำสั่งซื้อ #" + orderId + " แล้ว", { description: "อนุมัติและส่งเหรียญทันที (ผู้เล่นได้รับ ≤45 วิ)" })
      void loadEd(); void loadOrders(); void loadAudit()
    } catch (e) {
      toast.error((e as Error).message === "AUTH" ? "หมดเซสชัน กรุณาเข้าสู่ระบบใหม่" : "ผูกไม่สำเร็จ: " + (e as Error).message)
    } finally { setBusy(null) }
  }

  const enterDashboard = useCallback(() => {
    setAuthed(true)
    void loadOverview()
    void loadOrders() /* v9.30 — โหลดงานค้าง (สลิปรอตรวจ) ตั้งแต่เข้า เพื่อโชว์ badge ทุกเมนู */
    void loadAnalytics() /* v9.32 — โหลดกราฟแนวโน้ม 14 วัน สำหรับหน้าภาพรวม */
    lastPend.current = null /* v9.32 — เข้ารอบใหม่ รีเซ็ตจุดเทียบแจ้งเตือน */
    /* ═══ v9.34 — แดชบอร์ดเรียลไทม์ ═══
       รีเฟรชข้อมูล "แท็บที่กำลังดู" ทุก 6 วิ เมื่อจอมองเห็น — สลิปใหม่/คำสั่งซื้อ/รายการชำระเงิน
       ขึ้นเองโดยไม่ต้องกดรีเฟรช (แท็บ EasyDonate เซิร์ฟเวอร์ auto-sync เองทุกช่องว่าง ≥60 วิ)
       กราฟแนวโน้ม (aggregate 14 วัน) หนักกว่า → โพลช้ากว่าทุก 45 วิ เฉพาะแท็บภาพรวม/สถิติผู้เล่น */
    if (tick.current) clearInterval(tick.current)
    tick.current = setInterval(() => {
      if (document.visibilityState !== "visible") return
      const t = tabRef.current
      setLastRt(new Date())
      if (t === "ov") loadOverview()
      else if (t === "orders") loadOrders()
      else if (t === "revenue") loadRevenue()
      else if (t === "audit") loadAudit()
      else if (t === "easydonate") loadEd()
      else if (t === "online" || t === "players") loadPlayers()
      else if (t === "shop") loadShop()
      else if (t === "wheel") loadWheel()
    }, 6000)
    if (anaTick.current) clearInterval(anaTick.current)
    anaTick.current = setInterval(() => {
      if (document.visibilityState !== "visible") return
      const t = tabRef.current
      if (t === "ov" || t === "players") void loadAnalytics()
    }, 45000)
    /* v9.32 — โพลแจ้งเตือนสลิปรอตรวจทุก 10 วิ (endpoint count เดียว) */
    if (pendTick.current) clearInterval(pendTick.current)
    pendTick.current = setInterval(() => {
      if (document.visibilityState === "visible") void loadPend(true)
    }, 10000)
    void loadPend(false) /* รอบแรกเก็บจุดเทียบเงียบ ๆ */
    try {
      if (typeof Notification !== "undefined" && Notification.permission === "default") void Notification.requestPermission()
    } catch { /* เบราว์เซอร์ไม่รองรับ */ }
  }, [loadOverview, loadOrders, loadAnalytics, loadPend, loadRevenue, loadAudit, loadEd, loadPlayers, loadShop, loadWheel])

  useEffect(() => {
    api<{ authed: boolean }>("/api/admin/session")
      .then(j => { if (j.authed) enterDashboard(); else setAuthed(false) })
      .catch(() => setAuthed(false))
    return () => { if (tick.current) clearInterval(tick.current); if (pendTick.current) clearInterval(pendTick.current); if (anaTick.current) clearInterval(anaTick.current) }
  }, [enterDashboard])

  /* v9.34 — เก็บแท็บปัจจุบันใน ref (ลูปเรียลไทม์ 6 วิ ใน enterDashboard ครอบคลุมทุกแท็บแล้ว
     จึงถอด interval เดิมของแท็บออนไลน์ 20 วิ / คำสั่งซื้อ 30 วิ ออก — ไม่โพลซ้ำซ้อน) */
  useEffect(() => { tabRef.current = tab }, [tab])

  function switchTab(v: string) {
    setTab(v)
    if (v === "players" && !an) void loadAnalytics()
    if (v === "ota" && !ota) void loadOta()
    if (v === "audit" && !au) void loadAudit()
    if (v === "online") void loadPlayers()
    if (v === "shop" && !sh) void loadShop()
    if (v === "wheel" && !wh) void loadWheel()
    if (v === "orders" && !od) void loadOrders()
    if (v === "revenue" && !rv) void loadRevenue() /* v9.32 */
    if (v === "easydonate") void loadEd() /* v9.33 — โหลดใหม่ทุกครั้ง เพื่อเห็นผล auto-sync */
  }

  async function refreshAll() {
    setBusy("refresh")
    await Promise.all([
      loadOverview(),
      tab === "players" ? loadAnalytics() : Promise.resolve(),
      tab === "ota" ? loadOta() : Promise.resolve(),
      tab === "audit" ? loadAudit() : Promise.resolve(),
      tab === "online" ? loadPlayers() : Promise.resolve(),
      tab === "shop" ? loadShop() : Promise.resolve(),
      tab === "wheel" ? loadWheel() : Promise.resolve(),
      tab === "orders" ? loadOrders() : Promise.resolve(),
      tab === "revenue" ? loadRevenue() : Promise.resolve(),
      tab === "easydonate" ? loadEd() : Promise.resolve(),
    ])
    setBusy(null)
    toast.success("รีเฟรชข้อมูลแล้ว")
  }

  async function doPointer() {
    setBusy("pointer")
    try {
      const j = await api<{ info: string }>("/api/admin/publish", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "pointer" }),
      })
      toast.success("ประกาศ pointer แล้ว", { description: j.info })
      loadOta(); loadOverview(); loadAudit()
    } catch (e) { toast.error((e as Error).message) }
    setBusy(null)
  }

  async function doDeploy(notes: string) {
    setBusy("deploy")
    try {
      const j = await api<{ info: string; tail: string }>("/api/admin/publish", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "deploy", notes }),
      })
      toast.success(j.info, { description: "แอปที่ติดตั้งจะอัปเดตเองผ่าน pointer" })
      setShowDeploy(false)
      loadOta(); loadOverview(); loadAudit()
    } catch (e) { toast.error((e as Error).message) }
    setBusy(null)
  }

  async function clearTest() {
    setBusy("clear")
    try {
      const j = await api<{ deleted: number }>("/api/admin/clear-test", { method: "POST" })
      toast.success(`ลบข้อมูลทดสอบ ${j.deleted} เหตุการณ์`)
      setAn(null); loadAnalytics()
    } catch (e) { toast.error((e as Error).message) }
    setBusy(null)
  }

  async function logout() {
    await fetch("/api/admin/logout", { method: "POST", credentials: "same-origin" })
    if (tick.current) clearInterval(tick.current)
    if (pendTick.current) clearInterval(pendTick.current) /* v9.32 */
    lastPend.current = null
    document.title = "แดชบอร์ดแอดมิน — เป่ายิ้งฉุบ" /* v9.32 — คืนชื่อแท็บ */
    setAuthed(false); setOv(null); setAn(null); setOta(null); setAu(null); setPl(null); setSh(null); setRv(null)
    setDelPlayerTarget(null); setDelOrderTarget(null)
    toast("ออกจากระบบแล้ว")
  }

  /* v9.19 — ประกาศถึงผู้เล่น */
  async function doAnnounce() {
    if (!annTxt.trim()) { toast.error("กรอกข้อความประกาศก่อน"); return }
    setBusy("ann")
    try {
      await api("/api/admin/announce", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: annTxt.trim() }),
      })
      toast.success("ส่งประกาศแล้ว — เกมทุกเครื่องจะเห็นใน ≤45 วิ")
      setAnnTxt(""); loadOverview(); loadAudit()
    } catch (e) { toast.error((e as Error).message) }
    setBusy(null)
  }
  async function clearAnnounce() {
    setBusy("ann")
    try {
      await api("/api/admin/announce", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ clear: true }),
      })
      toast.success("ล้างประกาศแล้ว")
      loadOverview(); loadAudit()
    } catch (e) { toast.error((e as Error).message) }
    setBusy(null)
  }

  /* v9.30 — แถวที่กรองด้วยช่องค้นหา/สถานะ (คำนวณก่อนเรนเดอร์) */
  const pendN = od?.stats.pending ?? 0
  const qn = qOnline.trim().toLowerCase()
  const onlineRows = pl ? (qn ? pl.players.filter(r => (r.name || "").toLowerCase().includes(qn) || r.cid.toLowerCase().includes(qn)) : pl.players) : []
  const qo = qOrders.trim().toLowerCase()
  const orderRows = od
    ? od.orders.filter(o => odFilter === "all" || o.status === odFilter)
        .filter(o => !qo || (o.name || "").toLowerCase().includes(qo) || o.cid.toLowerCase().includes(qo) || String(o.id).includes(qo))
    : []
  const qa = qAudit.trim().toLowerCase()
  const auditRows = au ? (qa ? au.rows.filter(r => r.action.toLowerCase().includes(qa) || (r.detail || "").toLowerCase().includes(qa) || (r.ip || "").toLowerCase().includes(qa)) : au.rows) : []

  /* v9.32 — ชื่อแท็บเบราว์เซอร์โชว์จำนวนสลิปรอตรวจ (เห็นงานค้างแม้สลับไปแท็บอื่น) */
  useEffect(() => {
    document.title = pendN > 0 ? "(" + pendN + ") แดชบอร์ดแอดมิน — เป่ายิ้งฉุบ" : "แดชบอร์ดแอดมิน — เป่ายิ้งฉุบ"
  }, [pendN])

  if (authed === null) {
    return (
      <div className="dark min-h-screen flex flex-col bg-slate-950 text-slate-100">
        <main className="flex-1 flex flex-col items-center justify-center gap-3 p-6">
          <Loader2 className="h-8 w-8 animate-spin text-violet-400" aria-label="กำลังโหลด" />
          <p className="text-xs text-slate-500">กำลังตรวจสอบสิทธิ์…</p>
        </main>
        <Toaster theme="dark" position="top-center" richColors />
      </div>
    )
  }
  if (!authed) return <LoginScreen onOk={enterDashboard} />

  return (
    <div className="dark min-h-screen bg-slate-950 text-slate-100">
      <Toaster theme="dark" position="top-center" richColors />
      <div aria-hidden className="pointer-events-none fixed inset-x-0 top-0 h-72 bg-[radial-gradient(ellipse_at_top,rgba(124,58,237,0.12),transparent_65%)]" />

      {/* ═══ แถบข้าง (เดสก์ท็อป ≥lg) ═══ */}
      <aside className="hidden lg:flex fixed inset-y-0 left-0 w-60 z-30 flex-col border-r border-slate-800/80 bg-slate-950/95 backdrop-blur">
        <div className="flex items-center gap-3 px-4 h-16 border-b border-slate-800/80 shrink-0">
          <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-violet-600 to-fuchsia-500 grid place-items-center shadow-lg shadow-violet-900/40 shrink-0">
            <ShieldCheck className="h-5 w-5 text-white" aria-hidden />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold leading-tight">แดชบอร์ดแอดมิน</p>
            <p className="text-[11px] text-slate-500 font-mono">เกม v{ov?.gameApp ?? "—"}</p>
          </div>
        </div>
        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5" aria-label="เมนูแดชบอร์ด">
          {NAV.map(g => (
            <div key={g.group}>
              <p className="px-3 mb-1.5 text-[10px] font-semibold tracking-widest text-slate-500 uppercase">{g.group}</p>
              <div className="space-y-0.5">
                {g.items.map(it => {
                  const active = tab === it.k
                  return (
                    <button key={it.k} onClick={() => switchTab(it.k)} aria-current={active ? "page" : undefined}
                      className={"w-full flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-all " +
                        (active ? BTN_GRAD + " font-semibold"
                          : "text-slate-400 hover:bg-slate-900 hover:text-slate-100")}>
                      <it.icon className={"h-4 w-4 shrink-0 " + (active ? "text-white" : "text-slate-500")} aria-hidden />
                      <span className="flex-1 text-left">{it.label}</span>
                      {it.k === "online" && (ov?.onlineNow ?? 0) > 0 && (
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 ring-1 ring-inset ring-emerald-500/40">
                          {ov?.onlineNow}
                        </span>
                      )}
                      {it.k === "orders" && pendN > 0 && (
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300 ring-1 ring-inset ring-amber-500/40">
                          {pendN}
                        </span>
                      )}
                      {active && <span className="h-1.5 w-1.5 rounded-full bg-white/90 shrink-0" aria-hidden />}
                    </button>
                  )
                })}
              </div>
            </div>
          ))}
        </nav>
        <div className="px-4 py-3.5 border-t border-slate-800/80 text-[11px] text-slate-500 flex items-center justify-between gap-2 shrink-0">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" aria-hidden /> เซิร์ฟเวอร์ปกติ
          </span>
          <span className="font-mono">{ov ? fmtTime(ov.serverTime) : "—"}</span>
        </div>
      </aside>

      <div className="lg:pl-60 flex min-h-screen flex-col">
        {/* ═══ หัวบน ═══ */}
        <header className="sticky top-0 z-20 border-b border-slate-800/80 bg-slate-950/85 backdrop-blur">
          <div className="mx-auto max-w-6xl px-3 sm:px-5 h-16 flex items-center gap-2.5">
            <div className="lg:hidden h-9 w-9 rounded-lg bg-gradient-to-br from-violet-600 to-fuchsia-500 grid place-items-center shrink-0">
              <ShieldCheck className="h-4 w-4 text-white" aria-hidden />
            </div>
            <div className="lg:hidden min-w-0 flex-1">
              <h1 className="text-sm font-bold leading-tight truncate">แดชบอร์ดแอดมิน</h1>
              <p className="text-[11px] text-slate-500 truncate">เป่ายิ้งฉุบ{ov?.gameApp ? " · v" + ov.gameApp : ""}</p>
            </div>
            <div className="hidden lg:block min-w-0 flex-1">
              <p className="text-[10px] font-semibold tracking-widest text-slate-500 uppercase truncate">{NAV.find(g => g.items.some(it => it.k === tab))?.group ?? "แดชบอร์ด"}</p>
              <h1 className="text-sm font-bold leading-tight">{CUR[tab]?.title ?? "แดชบอร์ดแอดมิน"}</h1>
            </div>
            <span className="hidden sm:inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold bg-emerald-500/10 text-emerald-300 ring-1 ring-inset ring-emerald-500/30">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" aria-hidden />
              {ov?.onlineNow ?? 0} ออนไลน์
            </span>
            {/* v9.34 — badge เรียลไทม์: แสดงเวลาอัปเดตข้อมูลล่าสุดของแท็บที่เปิดอยู่ */}
            <span className="hidden md:inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold bg-violet-500/10 text-violet-300 ring-1 ring-inset ring-violet-500/30" title="ข้อมูลแท็บที่เปิดอยู่รีเฟรชอัตโนมัติทุก 6 วินาที">
              <span className="h-1.5 w-1.5 rounded-full bg-violet-400 animate-pulse" aria-hidden />
              LIVE{lastRt ? " · " + lastRt.toLocaleTimeString("th-TH", { hour12: false }) : ""}
            </span>
            {pendN > 0 && (
              <span className="hidden sm:inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold bg-amber-500/10 text-amber-300 ring-1 ring-inset ring-amber-500/30">
                <Clock3 className="h-3 w-3" aria-hidden /> รอตรวจ {pendN}
              </span>
            )}
            <Button variant="ghost" size="icon" onClick={refreshAll} aria-label="รีเฟรช" className="text-slate-400 hover:text-white hover:bg-slate-800">
              {busy === "refresh" ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
            </Button>
            <Button variant="ghost" size="icon" onClick={() => setShowPwd(true)} aria-label="เปลี่ยนรหัสผ่าน" className="text-slate-400 hover:text-white hover:bg-slate-800">
              <KeyRound className="h-4 w-4" />
            </Button>
            <Button variant="ghost" size="icon" onClick={logout} aria-label="ออกจากระบบ" className="text-rose-300 hover:text-rose-200 hover:bg-rose-950/40">
              <LogOut className="h-4 w-4" />
            </Button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-3 sm:px-5 py-4 sm:py-6">
          <Tabs value={tab} onValueChange={switchTab}>
            {/* ═══ เมนูมือถือ (<lg): ชิปเลื่อนแนวนอน — ไม่ต้องกดเปิด แตะเดียวถึง ═══ */}
            <div className="lg:hidden mb-4">
              <div className={"flex gap-1.5 pb-1 " + SCROLL_X}>
                {NAV.flatMap(g => g.items).map(it => {
                  const active = tab === it.k
                  return (
                    <button key={it.k} onClick={() => switchTab(it.k)} aria-current={active ? "page" : undefined}
                      className={"inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs border transition-colors " +
                        (active ? BTN_GRAD + " border-transparent font-semibold"
                          : "border-slate-700/80 bg-slate-900/60 text-slate-300 hover:bg-slate-800")}>
                      <it.icon className="h-3.5 w-3.5" aria-hidden />
                      {it.label}
                      {it.k === "online" && (ov?.onlineNow ?? 0) > 0 && <span className="rounded-full bg-emerald-500/25 px-1.5 text-[10px] font-bold text-emerald-300">{ov?.onlineNow}</span>}
                      {it.k === "orders" && pendN > 0 && <span className="rounded-full bg-amber-500/25 px-1.5 text-[10px] font-bold text-amber-300">{pendN}</span>}
                    </button>
                  )
                })}
              </div>
            </div>

            {/* ═══ ภาพรวม ═══ */}
            <TabsContent value="ov" className="space-y-5">
              <SectionHead icon={LayoutDashboard} tone="violet" title="ภาพรวม" desc="สถานะระบบ · การเผยแพร่ · ประกาศถึงผู้เล่น"
                right={<span className="hidden sm:inline-flex items-center gap-1.5 text-[11px] text-slate-500">
                  <span className="h-1.5 w-1.5 rounded-full bg-violet-400/80" aria-hidden /> รีเฟรชอัตโนมัติทุก 30 วิ
                  <Bell className="h-3 w-3 text-amber-400/80" aria-hidden /> แจ้งเตือนสลิปใหม่ทุก 10 วิ
                </span>} />
              <ActionStrip pend={pendN} synced={ov ? ov.allSynced : null} onGo={switchTab} />
              <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3">
                <StatCard icon={Wifi} tone="emerald" label="ออนไลน์ตอนนี้"
                  value={ov ? String(ov.onlineNow) : "—"}
                  sub={`จากผู้เล่นทั้งหมด ${ov?.playersTotal ?? 0} คน (heartbeat 45 วิ)`} />
                <StatCard icon={Globe} tone="violet" label="เวอร์ชันออนไลน์"
                  value={ov?.gameApp ? "v" + ov.gameApp : "—"}
                  sub={ov?.manifest ? ov.manifest.notes.slice(0, 44) : "ไม่พบ manifest"} />
                <StatCard icon={Package} tone="fuchsia" label="APK ที่เสิร์ฟ"
                  value={ov?.apk ? fmtSize(ov.apk.size) : "—"}
                  sub={ov?.apk ? "md5 " + ov.apk.md5.slice(0, 8) + "… · " + fmtTime(ov.apk.mtime) : "ไม่พบไฟล์"} />
                <StatCard icon={Users} tone="emerald" label="ผู้เล่นวันนี้"
                  value={ov ? String(ov.playersToday) : "—"} sub="เปิดเกมวันนี้ (จาก telemetry)" />
                <StatCard icon={Swords} tone="amber" label="แมตช์วันนี้"
                  value={ov ? String(ov.matchesToday) : "—"} sub={`เหตุการณ์รวม ${ov?.totalEvents ?? 0}`} />
              </div>

              {/* v9.32 — กราฟแนวโน้มผู้เล่น 14 วันล่าสุด (จาก analytics) */}
              <Card className="bg-slate-900/70 border-slate-800/80">
                <CardHeader className="pb-3">
                  <CardTitle className="text-sm flex items-center gap-2.5">
                    <span className={"h-7 w-7 rounded-lg grid place-items-center ring-1 ring-inset shrink-0 " + TONE.violet}>
                      <TrendingUp className="h-3.5 w-3.5" aria-hidden />
                    </span>
                    แนวโน้มผู้เล่น 14 วันล่าสุด
                    <span className="text-[11px] font-normal text-slate-500">· ผู้เล่นที่เปิดเกม vs จำนวนแมตช์ต่อวัน</span>
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  {an ? (
                    <>
                      <BarsChart data={an.series.map(s => ({ label: dayShort(s.d), a: s.players, b: s.matches }))} legend={["ผู้เล่นเปิดเกม", "แมตช์"]} />
                      <p className="mt-1.5 text-[11px] text-slate-500">รวม {an.totalPlayers} ผู้เล่น · {an.totalMatches.toLocaleString("th-TH")} แมตช์{an.winRate !== null ? " · อัตราชนะ " + an.winRate + "%" : ""} — ดูละเอียดในแท็บสถิติผู้เล่น</p>
                    </>
                  ) : (
                    <Loading label="กำลังโหลดกราฟแนวโน้ม" />
                  )}
                </CardContent>
              </Card>

              <div className="grid md:grid-cols-2 gap-3">
                <Card className="bg-slate-900/70 border-slate-800/80">
                  <CardHeader className="pb-3">
                    <CardTitle className="text-sm flex items-center gap-2.5">
                      <span className={"h-7 w-7 rounded-lg grid place-items-center ring-1 ring-inset shrink-0 " + TONE.violet}>
                        <Radio className="h-3.5 w-3.5" aria-hidden />
                      </span>
                      การประกาศอัปเดต (pointer)
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3.5">
                    <div className="rounded-lg bg-slate-950/70 border border-slate-800 p-3 space-y-1.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-500">topic ntfy</span>
                        <span className="font-mono text-slate-300 truncate">{ota?.ptrTopic || "rps-upd-…"}</span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-500">ประกาศล่าสุด</span>
                        <span className="text-slate-200">{fmtTime(ov?.lastPtr ?? null)}</span>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button size="sm" disabled={busy === "pointer"} onClick={doPointer} className={BTN_GRAD}>
                        {busy === "pointer" ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Send className="h-4 w-4 mr-1" />}
                        ประกาศ pointer ใหม่
                      </Button>
                      <Button size="sm" variant="outline" disabled={busy === "deploy"} onClick={() => setShowDeploy(true)}
                        className="border-violet-500/50 text-violet-200 hover:bg-violet-950/50">
                        <Rocket className="h-4 w-4 mr-1" /> Deploy เต็มรูปแบบ
                      </Button>
                    </div>
                    <p className="text-[11px] text-slate-500">Deploy เต็มรูปแบบ = คัดลอกไฟล์ + manifest + pointer + ตรวจปลายทาง (เหมือน deploy_publish.sh)</p>
                  </CardContent>
                </Card>

                <Card className="bg-slate-900/70 border-slate-800/80">
                  <CardHeader className="pb-3">
                    <CardTitle className="text-sm flex items-center gap-2.5">
                      <span className={"h-7 w-7 rounded-lg grid place-items-center ring-1 ring-inset shrink-0 " + TONE.emerald}>
                        <FileCheck2 className="h-3.5 w-3.5" aria-hidden />
                      </span>
                      สถานะไฟล์เซิร์ฟเวอร์
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      {ov?.allSynced
                        ? <Badge className="bg-emerald-600/20 text-emerald-300 border border-emerald-700/50"><FileCheck2 className="h-3 w-3 mr-1" /> ตรงกับต้นทางทั้งหมด</Badge>
                        : <Badge className="bg-amber-600/20 text-amber-300 border border-amber-700/50"><FileWarning className="h-3 w-3 mr-1" /> มีไฟล์ไม่ตรงต้นทาง</Badge>}
                      <a href={ov?.puburl || "#"} target="_blank" rel="noreferrer" className="text-xs text-violet-300 inline-flex items-center gap-1 hover:underline">
                        เปิดเกม <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                    <div className="rounded-lg bg-slate-950/70 border border-slate-800 p-3 space-y-1.5 text-xs">
                      <div className="flex items-center justify-between gap-2"><span className="text-slate-500">ไฟล์ใน public/</span><span className="text-slate-200">{ov?.files.length ?? 0} ไฟล์</span></div>
                      <div className="flex items-center justify-between gap-2"><span className="text-slate-500">แอดมินออนไลน์ (session)</span><span className="text-slate-200">{ov?.adminSessions ?? 0}</span></div>
                      <div className="flex items-center justify-between gap-2"><span className="text-slate-500">เวลาเซิร์ฟเวอร์</span><span className="text-slate-200">{fmtTime(ov?.serverTime ?? null)}</span></div>
                    </div>
                  </CardContent>
                </Card>

                <Card className="bg-slate-900/70 border-slate-800/80 md:col-span-2">
                  <CardHeader className="pb-3">
                    <CardTitle className="text-sm flex items-center gap-2.5">
                      <span className={"h-7 w-7 rounded-lg grid place-items-center ring-1 ring-inset shrink-0 " + TONE.amber}>
                        <Megaphone className="h-3.5 w-3.5" aria-hidden />
                      </span>
                      ประกาศถึงผู้เล่นทุกเครื่อง
                      {ov?.announce && <Badge className="bg-amber-600/20 text-amber-300 border border-amber-700/50 ml-1">กำลังแสดง</Badge>}
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    {ov?.announce ? (
                      <div className="rounded-lg border border-amber-700/50 bg-amber-950/30 px-3 py-2.5 flex items-start gap-2">
                        <Megaphone className="h-4 w-4 text-amber-300 mt-0.5 shrink-0" aria-hidden />
                        <p className="text-xs text-amber-100 flex-1">{ov.announce.text}</p>
                      </div>
                    ) : (
                      <p className="text-xs text-slate-500">ยังไม่มีประกาศ — เกมทุกเครื่องจะเห็นโมดัลประกาศภายใน 45 วิหลังส่ง (แสดงครั้งเดียวต่อเครื่อง)</p>
                    )}
                    <div className="flex flex-col sm:flex-row gap-2">
                      <div className="relative flex-1">
                        <Input value={annTxt} onChange={e => setAnnTxt(e.target.value)} maxLength={200}
                          placeholder="ข้อความประกาศ เช่น ทัวร์นาเมนต์เริ่ม 20:00 น. รางวัล 1,000 เหรียญ"
                          className="bg-slate-950 border-slate-700 text-slate-100 pr-14" />
                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-mono text-slate-600 pointer-events-none">{annTxt.length}/200</span>
                      </div>
                      <div className="flex gap-2">
                        <Button size="sm" disabled={busy === "ann" || !annTxt.trim()} onClick={doAnnounce} className="bg-amber-600 hover:bg-amber-500 text-white">
                          {busy === "ann" ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Megaphone className="h-4 w-4 mr-1" />} ส่งประกาศ
                        </Button>
                        <Button size="sm" variant="outline" disabled={busy === "ann" || !ov?.announce} onClick={clearAnnounce}
                          className="border-slate-700 text-slate-300"><Trash2 className="h-4 w-4 mr-1" /> ล้าง</Button>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </div>
            </TabsContent>

            {/* ═══ v9.19 — ออนไลน์ ═══ */}
            <TabsContent value="online" className="space-y-5">
              <SectionHead icon={Wifi} tone="emerald" title="ผู้เล่นออนไลน์" desc="เห็นใครกำลังเล่นแบบเรียลไทม์"
                right={<div className="flex flex-wrap items-center gap-2">
                  <span className="hidden md:inline-flex items-center gap-1.5 text-[11px] text-slate-500">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" aria-hidden />
                    รีเฟรชอัตโนมัติ 20 วิ{sync ? " · อัปเดตล่าสุด " + sync : ""}
                  </span>
                  <Button size="sm" variant="outline" onClick={() => setGrantTarget({ bulk: "online" })}
                    className="border-amber-600/60 text-amber-300 hover:bg-amber-950/50">
                    <Coins className="h-4 w-4 mr-1" /> ให้ทุกคนที่ออนไลน์
                  </Button>
                  <Button size="sm" variant="ghost" onClick={loadPlayers} className="text-slate-300 hover:bg-slate-800">
                    <RefreshCw className="h-4 w-4 mr-1" /> รีเฟรช
                  </Button>
                </div>} />
              <div className="grid grid-cols-3 gap-3">
                <StatCard icon={Wifi} tone="emerald" label="ออนไลน์ตอนนี้" value={pl ? String(pl.onlineNow) : "—"} sub="ping ภายใน 90 วิ" />
                <StatCard icon={Users} tone="violet" label="ผู้เล่นทั้งหมด" value={pl ? String(pl.total) : "—"} sub="เครื่องที่เคยเปิดเกม" />
                <StatCard icon={Activity} tone="amber" label="เปิดเกม 24 ชม." value={pl ? String(pl.active24h) : "—"} sub="ผู้เล่นที่ยังไม่ห่าง" />
              </div>
              <Card className="bg-slate-900/70 border-slate-800/80">
                <CardHeader className="pb-3 border-b border-slate-800/60 space-y-2.5">
                  <CardTitle className="text-sm flex items-center gap-2.5">
                    <span className={"h-7 w-7 rounded-lg grid place-items-center ring-1 ring-inset shrink-0 " + TONE.emerald}>
                      <Users className="h-3.5 w-3.5" aria-hidden />
                    </span>
                    รายชื่อผู้เล่น <span className="text-slate-500 font-normal">(ออนไลน์ขึ้นก่อน)</span>
                  </CardTitle>
                  <div className="flex items-center gap-2">
                    <div className="relative flex-1 sm:max-w-[240px]">
                      <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-500 pointer-events-none" aria-hidden />
                      <Input value={qOnline} onChange={e => setQOnline(e.target.value)} placeholder="ค้นหาชื่อหรือ cid…"
                        className="h-8 bg-slate-950 border-slate-700 text-xs pl-8" />
                    </div>
                    <span className="text-[11px] text-slate-500 whitespace-nowrap">{onlineRows.length}/{pl?.players.length ?? 0} คน</span>
                  </div>
                </CardHeader>
                <CardContent className="p-0">
                  <div className={SCROLL_CLS + " max-h-[480px]"}>
                    <Table>
                      <TableHeader className="[&_th]:sticky [&_th]:top-0 [&_th]:z-10 [&_th]:bg-slate-950/95 [&_th]:backdrop-blur [&_th]:border-b [&_th]:border-slate-800/80"><TableRow className="border-slate-800/80 bg-slate-950/60 hover:bg-slate-950/60">
                        <TableHead>ผู้เล่น</TableHead><TableHead className="text-right">เหรียญ</TableHead><TableHead>Lv</TableHead>
                        <TableHead className="hidden sm:table-cell">ชนะ/แมตช์</TableHead><TableHead className="hidden sm:table-cell">เวอร์ชัน</TableHead>
                        <TableHead>เห็นล่าสุด</TableHead><TableHead className="text-right">จัดการ</TableHead>
                      </TableRow></TableHeader>
                      <TableBody className="[&>tr:nth-child(even)]:bg-white/[0.03]">
                        {!pl && <TableRow className="border-slate-800/80"><TableCell colSpan={7} className="py-8"><Loading /></TableCell></TableRow>}
                        {pl && pl.players.length === 0 && <TableRow className="border-slate-800/80"><TableCell colSpan={7}><EmptyState icon={Wifi} title="ยังไม่มีผู้เล่น" desc="เปิดเกม v9.19.0+ สักครั้ง heartbeat จะเข้ามาเอง" /></TableCell></TableRow>}
                        {pl && pl.players.length > 0 && onlineRows.length === 0 && <TableRow className="border-slate-800/80"><TableCell colSpan={7}><EmptyState icon={Search} title="ไม่พบผู้เล่นที่ตรงกับคำค้นหา" desc="ลองพิมพ์ชื่อหรือ cid ใหม่" /></TableCell></TableRow>}
                        {onlineRows.map(r => (
                          <TableRow key={r.cid} className={"border-slate-800/80 " + (r.online ? "bg-emerald-950/20 hover:bg-emerald-950/30" : "hover:bg-slate-800/30")}>
                            <TableCell>
                              <div className="flex items-center gap-2.5">
                                <span className={"h-2 w-2 rounded-full shrink-0 " + (r.online ? "bg-emerald-400 animate-pulse" : "bg-slate-600")} aria-hidden />
                                <span className="h-8 w-8 rounded-lg bg-slate-800/80 grid place-items-center text-base shrink-0" aria-hidden>{r.avatar || "🎮"}</span>
                                <div className="min-w-0">
                                  <p className="text-xs font-semibold text-slate-100 truncate max-w-[120px]">{r.name || "ผู้เล่นนิรนาม"}</p>
                                  <p className="text-[10px] font-mono text-slate-500">{r.cid.slice(0, 10)}</p>
                                </div>
                              </div>
                            </TableCell>
                            <TableCell className="text-right text-xs font-semibold text-amber-200 whitespace-nowrap">🪙 {r.coins ?? "—"}</TableCell>
                            <TableCell className="text-xs text-slate-300">{r.level ?? "—"}</TableCell>
                            <TableCell className="hidden sm:table-cell text-xs text-slate-300">{r.wins ?? 0}/{r.matches ?? 0}</TableCell>
                            <TableCell className="hidden sm:table-cell text-xs">
                              <div className="flex flex-col gap-0.5">
                                <span className="text-slate-400">v{r.version ?? "—"}</span>
                                {r.shell && <span className={"w-fit rounded px-1 py-px text-[9px] font-semibold " + (cmpVer(r.shell, CUR_SHELL) >= 0 ? "bg-emerald-900/60 text-emerald-300" : "bg-amber-900/60 text-amber-300")} title="เวอร์ชันเชลล์ APK (เก่า = แนบสลิป/บันทึก QR ใช้ไม่ได้ — ต้องอัปเดตแอป)">sh {r.shell}</span>}
                              </div>
                            </TableCell>
                            <TableCell className="text-[11px] whitespace-nowrap">
                              {r.online ? <span className="text-emerald-300 font-semibold">ออนไลน์</span> : <span className="text-slate-400">{fmtTime(r.lastSeen)}</span>}
                            </TableCell>
                            <TableCell className="text-right">
                              <Button size="sm" variant="outline" aria-label="ให้เหรียญ" onClick={() => setGrantTarget({ cid: r.cid })}
                                className="border-amber-700/60 text-amber-300 hover:bg-amber-950/50 h-7 px-2">
                                <CircleDollarSign className="h-3.5 w-3.5" />
                              </Button>
                              <Button size="sm" variant="outline" aria-label="ลบผู้เล่น" title="ลบผู้เล่นนี้ถาวร" onClick={() => setDelPlayerTarget({ cid: r.cid, name: r.name || "ผู้เล่นนิรนาม", online: r.online })}
                                className="ml-1.5 h-7 w-7 border-rose-800/60 p-0 text-rose-300 hover:bg-rose-950/40">
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </CardContent>
              </Card>
              <p className="text-[11px] text-slate-500">ผู้เล่น &quot;ออนไลน์&quot; = เปิดเกม v9.19.0+ และ ping ภายใน 90 วิ · ให้เหรียญแล้วผู้เล่นจะได้รับใน heartbeat ถัดไป (≤45 วิ) พร้อมแจ้งเตือนในเกม · ปุ่มถังขยะ = ลบโปรไฟล์ผู้เล่นถาวร (มีกล่องยืนยันก่อนลบทุกครั้ง)</p>
            </TabsContent>

            {/* ═══ v9.19 — ร้านค้า ═══ */}
            <TabsContent value="shop" className="space-y-5">
              <SectionHead icon={Store} tone="violet" title="ร้านค้าในเกม" desc="เพิ่ม ลด แก้ราคา แล้วส่งทับเกมทุกเครื่อง" />
              {!sh ? (
                <Card className="bg-slate-900/70 border-slate-800/80"><CardContent className="py-10"><Loading label="กำลังโหลดร้านค้า" /></CardContent></Card>
              ) : (
                <ShopEditor key={sh.override ? "override" : "default"} override={sh.override} onSaved={() => { loadShop(); loadAudit() }} />
              )}
            </TabsContent>

            {/* ═══ v9.20 — กงล้อนำโชค · v9.21 เพิ่มสถิติการหมุนจริง ═══ */}
            <TabsContent value="wheel" className="space-y-5">
              <SectionHead icon={FerrisWheel} tone="amber" title="กงล้อนำโชค" desc="แก้ไข เพิ่ม ลบ สลับช่องรางวัล + น้ำหนักโอกาส + ทดลองหมุน ส่งทับวงล้อทุกเครื่อง" />
              {!wh ? (
                <Card className="bg-slate-900/70 border-slate-800/80"><CardContent className="py-10"><Loading label="กำลังโหลดกงล้อ" /></CardContent></Card>
              ) : (
                <>
                  <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                    <StatCard icon={FerrisWheel} tone="amber" label="หมุน 24 ชม."
                      value={String(wh.stats?.n24 ?? 0)}
                      sub={`ฟรี ${wh.stats?.free24 ?? 0} ครั้ง · เสียเหรียญ ${(wh.stats?.n24 ?? 0) - (wh.stats?.free24 ?? 0)} ครั้ง`} />
                    <StatCard icon={Coins} tone="amber" label="เหรียญแจกผ่านกงล้อ 24 ชม."
                      value={`🪙 ${(wh.stats?.coins24 ?? 0).toLocaleString()}`} />
                    <StatCard icon={Zap} tone="violet" label="XP แจกผ่านกงล้อ 24 ชม."
                      value={`⚡ ${(wh.stats?.xp24 ?? 0).toLocaleString()}`} />
                    <StatCard icon={Activity} tone="emerald" label="หมุนสะสมทั้งหมด"
                      value={(wh.stats?.nAll ?? 0).toLocaleString()} sub="นับจาก beacon wheel_spin ทุกเครื่อง" />
                  </div>
                  <WheelEditor key={wh.override ? "override" : "default"} override={wh.override} onSaved={() => { loadWheel(); loadAudit() }} />
                  <WheelRecent stats={wh.stats} />
                </>
              )}
            </TabsContent>

            {/* ═══ ผู้เล่น ═══ */}
            <TabsContent value="players" className="space-y-5">
              <SectionHead icon={Users} tone="violet" title="สถิติผู้เล่น" desc="ข้อมูลรวมจาก telemetry 14 วันล่าสุด" />
              {!an ? (
                <Card className="bg-slate-900/70 border-slate-800/80"><CardContent className="py-10"><Loading label="กำลังโหลดสถิติ" /></CardContent></Card>
              ) : (
                <>
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                    <StatCard icon={Users} tone="emerald" label="ผู้เล่นรวม" value={String(an.totalPlayers)} sub={`ใน ${an.days} วันล่าสุด`} />
                    <StatCard icon={Swords} tone="amber" label="แมตช์รวม" value={String(an.totalMatches)} sub={`ใน ${an.days} วันล่าสุด`} />
                    <StatCard icon={Trophy} tone="violet" label="อัตราชนะผู้เล่น" value={an.winRate === null ? "—" : an.winRate + "%"} sub="ชนะ / (ชนะ+แพ้+เสมอ)" />
                    <StatCard icon={Activity} tone="fuchsia" label="ข้อมูลทดสอบ" value={String(an.testEvents)} sub="cid ขึ้นต้น test-" />
                  </div>

                  <Card className="bg-slate-900/70 border-slate-800/80">
                    <CardHeader className="pb-0">
                      <CardTitle className="text-sm flex items-center gap-2.5">
                        <span className={"h-7 w-7 rounded-lg grid place-items-center ring-1 ring-inset shrink-0 " + TONE.violet}>
                          <Activity className="h-3.5 w-3.5" aria-hidden />
                        </span>
                        ผู้เล่น &amp; แมตช์รายวัน ({an.days} วัน)
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <BarsChart data={an.series.map(s => ({ label: dayShort(s.d), a: s.players, b: s.matches }))} legend={["ผู้เล่น", "แมตช์"]} />
                    </CardContent>
                  </Card>

                  <div className="grid md:grid-cols-3 gap-3">
                    <Card className="bg-slate-900/70 border-slate-800/80">
                      <CardHeader className="pb-2"><CardTitle className="text-sm">โหมดยอดนิยม</CardTitle></CardHeader>
                      <CardContent className="space-y-2.5">
                        {an.modes.length === 0 && <p className="text-xs text-slate-500">ยังไม่มีข้อมูลแมตช์</p>}
                        {an.modes.slice(0, 6).map(m => (
                          <HBar key={m.mode} label={MODE_TH[m.mode] || m.mode} value={m.n} max={an.modes[0]?.n || 1} color="bg-gradient-to-r from-violet-600 to-fuchsia-500" />
                        ))}
                      </CardContent>
                    </Card>
                    <Card className="bg-slate-900/70 border-slate-800/80">
                      <CardHeader className="pb-2"><CardTitle className="text-sm">ผลแมตช์ของผู้เล่น</CardTitle></CardHeader>
                      <CardContent className="space-y-2.5">
                        <HBar label="ชนะ" value={an.results.win} max={Math.max(1, an.totalMatches)} color="bg-emerald-500" />
                        <HBar label="แพ้" value={an.results.lose} max={Math.max(1, an.totalMatches)} color="bg-rose-500" />
                        <HBar label="เสมอ" value={an.results.draw} max={Math.max(1, an.totalMatches)} color="bg-slate-500" />
                        <p className="text-[11px] text-slate-500 pt-1">ชนะ {an.results.win} · แพ้ {an.results.lose} · เสมอ {an.results.draw}</p>
                      </CardContent>
                    </Card>
                    <Card className="bg-slate-900/70 border-slate-800/80">
                      <CardHeader className="pb-2"><CardTitle className="text-sm">เวอร์ชันไคลเอนต์ที่เปิดเล่น</CardTitle></CardHeader>
                      <CardContent className="flex flex-wrap gap-2">
                        {an.clientVersions.length === 0 && <p className="text-xs text-slate-500">ยังไม่มีข้อมูล</p>}
                        {an.clientVersions.map(cv => (
                          <Badge key={cv.v} variant="outline" className="border-slate-700 text-slate-200">v{cv.v} · {cv.players} คน</Badge>
                        ))}
                      </CardContent>
                    </Card>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-slate-200">เหตุการณ์ล่าสุด</h3>
                    <Button size="sm" variant="outline" disabled={busy === "clear" || an.testEvents === 0}
                      onClick={clearTest} className="border-rose-700/60 text-rose-300 hover:bg-rose-950/50">
                      {busy === "clear" ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Trash2 className="h-4 w-4 mr-1" />}
                      ล้างข้อมูลทดสอบ ({an.testEvents})
                    </Button>
                  </div>
                  <Card className="bg-slate-900/70 border-slate-800/80">
                    <div className={SCROLL_CLS + " max-h-80"}>
                      <Table>
                        <TableHeader className="[&_th]:sticky [&_th]:top-0 [&_th]:z-10 [&_th]:bg-slate-950/95 [&_th]:backdrop-blur [&_th]:border-b [&_th]:border-slate-800/80"><TableRow className="border-slate-800/80 bg-slate-950/60 hover:bg-slate-950/60"><TableHead>เวลา</TableHead><TableHead>ชนิด</TableHead><TableHead>โหมด</TableHead><TableHead>ผล</TableHead><TableHead>เวอร์ชัน</TableHead><TableHead>cid</TableHead></TableRow></TableHeader>
                        <TableBody className="[&>tr:nth-child(even)]:bg-white/[0.03]">
                          {an.recent.map(e => (
                            <TableRow key={e.id} className="border-slate-800/80 hover:bg-slate-800/30">
                              <TableCell className="text-xs text-slate-400 whitespace-nowrap">{fmtTime(e.createdAt)}</TableCell>
                              <TableCell><Badge variant="outline" className={e.t === "boot" ? "border-violet-700/60 text-violet-300" : "border-amber-700/60 text-amber-300"}>{e.t === "boot" ? "เปิดเกม" : "แมตช์"}</Badge></TableCell>
                              <TableCell className="text-xs">{e.mode ? (MODE_TH[e.mode] || e.mode) : "—"}</TableCell>
                              <TableCell className={"text-xs " + (e.res === "win" ? "text-emerald-300" : e.res === "lose" ? "text-rose-300" : "text-slate-400")}>{e.res === "win" ? "ชนะ" : e.res === "lose" ? "แพ้" : e.res === "draw" ? "เสมอ" : "—"}</TableCell>
                              <TableCell className="text-xs">v{e.v}</TableCell>
                              <TableCell className="text-[11px] font-mono text-slate-500">{e.cid.slice(0, 10)}</TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  </Card>
                </>
              )}
            </TabsContent>

            {/* ═══ v9.23 — คำสั่งซื้อเหรียญ (PromptPay + สลิป) ═══ */}
            <TabsContent value="orders" className="space-y-5">
              <SectionHead icon={ReceiptText} tone="fuchsia" title="คำสั่งซื้อเหรียญ" desc="ผู้เล่นจ่ายผ่าน QR PromptPay และแนบสลิป — ตรวจแล้วกดอนุมัติเพื่อส่งเหรียญให้ผู้เล่น" />
              {!od ? (
                <Card className="bg-slate-900/70 border-slate-800/80"><CardContent className="py-10"><Loading label="กำลังโหลดคำสั่งซื้อ" /></CardContent></Card>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                    <StatCard icon={Clock3} tone="amber" label="รอตรวจสอบ" value={String(od.stats.pending)} sub={od.stats.pending > 0 && od.stats.oldestPending ? "รอเก่าสุด " + fmtTime(od.stats.oldestPending) : "ไม่มีค้าง"} />
                    <StatCard icon={CircleDollarSign} tone="emerald" label="รายได้รวม" value={"฿" + od.stats.revenueAll.toLocaleString("th-TH")} sub={"อนุมัติแล้ว " + od.stats.approvedAll + " รายการ"} />
                    <StatCard icon={Coins} tone="violet" label="เหรียญขายแล้ว" value={od.stats.coinsSold.toLocaleString("th-TH")} sub={"จากทุกคำสั่งซื้อที่อนุมัติ"} />
                    <StatCard icon={TrendingUp} tone="fuchsia" label="อนุมัติวันนี้" value={String(od.stats.approvedToday)} sub={"รายได้วันนี้ ฿" + od.stats.revenueToday.toLocaleString("th-TH")} />
                  </div>

                  {od.stats.pending > 0 && (
                    <Card className="border-amber-700/40 bg-amber-500/5"><CardContent className="flex items-center gap-2 p-3.5 text-sm text-amber-300">
                      <Clock3 className="h-4 w-4 shrink-0" aria-hidden /> มีคำสั่งซื้อรอตรวจสลิป {od.stats.pending} รายการ — กด &quot;ดูสลิป&quot; เทียบกับการโอนเงินจริงในแอปธนาคาร แล้วอนุมัติเพื่อส่งเหรียญ
                    </CardContent></Card>
                  )}

                  <Card className="bg-slate-900/70 border-slate-800/80">
                    <CardHeader className="pb-3 border-b border-slate-800/60 space-y-2.5">
                      <CardTitle className="text-sm font-semibold text-slate-300">รายการคำสั่งซื้อล่าสุด</CardTitle>
                      <div className="flex flex-wrap items-center gap-2">
                        {([["all", "ทั้งหมด"], ["pending", "รอตรวจ"], ["approved", "อนุมัติแล้ว"], ["rejected", "ปฏิเสธ"]] as [OrderFilter, string][]).map(([k, lb]) => (
                          <button key={k} onClick={() => setOdFilter(k)} aria-pressed={odFilter === k}
                            className={"rounded-full px-3 py-1 text-xs font-medium border transition-colors " +
                              (odFilter === k ? BTN_GRAD + " border-transparent font-semibold"
                                : "border-slate-700/80 bg-slate-900/60 text-slate-300 hover:bg-slate-800")}>
                            {lb}{k === "pending" && pendN > 0 ? ` (${pendN})` : ""}
                          </button>
                        ))}
                        <div className="relative ml-auto w-full sm:w-56">
                          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-500 pointer-events-none" aria-hidden />
                          <Input value={qOrders} onChange={e => setQOrders(e.target.value)} placeholder="ค้นหาชื่อ / #id / cid…"
                            className="h-8 bg-slate-950 border-slate-700 text-xs pl-8" />
                        </div>
                      </div>
                    </CardHeader>
                    <CardContent className="p-0">
                      <div className={SCROLL_CLS + " max-h-[540px]"}>
                        <Table>
                          <TableHeader className="[&_th]:sticky [&_th]:top-0 [&_th]:z-10 [&_th]:bg-slate-950/95 [&_th]:backdrop-blur [&_th]:border-b [&_th]:border-slate-800/80"><TableRow className="bg-slate-950/60 hover:bg-slate-950/60">
                            <TableHead>เวลา</TableHead>
                            <TableHead>ผู้เล่น</TableHead>
                            <TableHead>แพ็กเกจ</TableHead>
                            <TableHead>สลิป</TableHead>
                            <TableHead>สถานะ</TableHead>
                            <TableHead className="text-right">จัดการ</TableHead>
                          </TableRow></TableHeader>
                          <TableBody className="[&>tr:nth-child(even)]:bg-white/[0.03]">
                            {od.orders.length === 0 && (
                              <TableRow><TableCell colSpan={6}><EmptyState icon={ReceiptText} title="ยังไม่มีคำสั่งซื้อ" desc="เมื่อผู้เล่นสั่งซื้อเหรียญในเกม (ร้านค้า → QR พร้อมเพย์ หรือ EasyDonate) รายการจะแสดงที่นี่" /></TableCell></TableRow>
                            )}
                            {od.orders.length > 0 && orderRows.length === 0 && (
                              <TableRow><TableCell colSpan={6}><EmptyState icon={Search} title="ไม่พบรายการที่ตรงกับตัวกรอง" desc="ลองเปลี่ยนคำค้นหาหรือเลือกสถานะอื่น" /></TableCell></TableRow>
                            )}
                            {orderRows.map(o => (
                              <TableRow key={o.id}>
                                <TableCell className="text-xs text-slate-400 whitespace-nowrap">{fmtTime(o.createdAt)}</TableCell>
                                <TableCell>
                                  <div className="flex min-w-0 items-center gap-2">
                                    <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-slate-800 text-[10px] font-bold text-slate-300">{o.name ? o.name.slice(0, 1).toUpperCase() : "?"}</span>
                                    <div className="min-w-0">
                                      <p className="flex items-center gap-1.5 truncate text-xs font-medium text-slate-200">{o.name || "(ไม่มีชื่อ)"}
                                        {o.shell && <span className={"shrink-0 rounded px-1 py-px text-[9px] font-semibold " + (cmpVer(o.shell, CUR_SHELL) >= 0 ? "bg-emerald-900/60 text-emerald-300" : "bg-amber-900/60 text-amber-300")} title="เวอร์ชันเชลล์ APK ของเครื่องที่สั่ง">sh {o.shell}</span>}
                                      </p>
                                      <p className="font-mono text-[10px] text-slate-500">#{o.id} · {o.cid.slice(0, 10)}</p>
                                    </div>
                                  </div>
                                </TableCell>
                                <TableCell className="whitespace-nowrap text-xs"><span className="font-bold text-slate-100">🪙 {o.coins.toLocaleString("th-TH")}</span><span className="text-slate-500"> · ฿{o.priceThb}</span></TableCell>
                                <TableCell>
                                  {/* v9.33 — easydonate = ไม่มีสลิป แสดงตราช่องทางแทน */}
                                  {o.payVia === "easydonate" ? (
                                    <Badge variant="outline" className="border-sky-700/60 text-sky-300">💠 EasyDonate</Badge>
                                  ) : (
                                    <Button variant="outline" size="sm" className="h-7 px-2 text-[11px]" disabled={busy === "slip" + o.id} onClick={() => void openSlip(o)}>
                                      <Eye className="mr-1 h-3 w-3" aria-hidden />ดูสลิป
                                    </Button>
                                  )}
                                </TableCell>
                                <TableCell>
                                  <Badge variant="outline" className={o.status === "pending" ? "border-amber-700/60 text-amber-300" : o.status === "approved" ? "border-emerald-700/60 text-emerald-300" : "border-rose-700/60 text-rose-300"}>
                                    {o.status === "pending" ? "รอตรวจสอบ" : o.status === "approved" ? "อนุมัติแล้ว" : "ปฏิเสธ"}</Badge>
                                  {o.status === "rejected" && o.adminNote && <p className="mt-0.5 max-w-[180px] truncate text-[10px] text-rose-300/80" title={o.adminNote}>💬 {o.adminNote}</p>}
                                </TableCell>
                                <TableCell className="whitespace-nowrap text-right">
                                  {o.status === "pending" ? (
                                    <>
                                      <Button size="sm" className="mr-1.5 h-7 bg-emerald-600 px-2.5 text-[11px] text-white hover:bg-emerald-500" disabled={busy === "od" + o.id} onClick={() => void decideOrder(o.id, "approve")}>อนุมัติ</Button>
                                      <Button variant="outline" size="sm" className="mr-1.5 h-7 border-rose-800/60 px-2.5 text-[11px] text-rose-300 hover:bg-rose-950/40" disabled={busy === "od" + o.id} onClick={() => setRejTarget({ id: o.id })}>ปฏิเสธ…</Button>
                                    </>
                                  ) : <span className="text-[11px] text-slate-500">{o.decidedAt ? "ตัดสิน " + fmtTime(o.decidedAt) : "—"}</span>}
                                  {/* v9.32 — ลบคำสั่งซื้อ/สลิป (ทุกสถานะ · ผ่านกล่องยืนยัน) */}
                                  <Button variant="outline" size="sm" aria-label="ลบคำสั่งซื้อ" title={"ลบคำสั่งซื้อ #" + o.id}
                                    className="ml-1.5 h-7 w-7 border-slate-700 p-0 text-slate-400 hover:border-rose-800/60 hover:bg-rose-950/40 hover:text-rose-300"
                                    disabled={busy === "od" + o.id} onClick={() => setDelOrderTarget({ id: o.id, name: o.name || "(ไม่มีชื่อ)", status: o.status, priceThb: o.priceThb })}>
                                    <Trash2 className="h-3.5 w-3.5" aria-hidden />
                                  </Button>
                                </TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </div>
                    </CardContent>
                  </Card>
                  <p className="text-[11px] text-slate-500">อนุมัติ = สร้างการส่งเหรียญทันที ผู้เล่นได้รับภายใน heartbeat ถัดไป (≤45 วิ) พร้อมแจ้งเตือนในเกม · ปฏิเสธ = ผู้เล่นเห็นสถานะและเหตุผลในหน้าเติมเหรียญของเกม · ปุ่มถังขยะ = ลบคำสั่งซื้อ/สลิปออกจากรายการ (มีกล่องยืนยัน)</p>
                </>
              )}

              <Dialog open={!!slipView} onOpenChange={o2 => { if (!o2) setSlipView(null) }}>
                <DialogContent className="max-w-md border-slate-800 bg-slate-900">
                  <DialogHeader>
                    <DialogTitle className="text-slate-100">สลิปคำสั่งซื้อ {slipView ? "#" + slipView.id : ""}</DialogTitle>
                    <DialogDescription className="text-slate-400">ตรวจสอบยอดโอนกับแอปธนาคารจริงก่อนอนุมัติ — ระบบยังไม่ตรวจสลิปอัตโนมัติ</DialogDescription>
                  </DialogHeader>
                  {slipView && <img src={slipView.url} alt="payment slip" className="w-full rounded-xl border border-slate-800" />}
                  {slipView && (() => {
                    const o = od?.orders.find(x => x.id === slipView.id)
                    if (!o || o.status !== "pending") return null
                    return (
                      <div className="flex gap-2">
                        <Button className="flex-1 bg-emerald-600 text-white hover:bg-emerald-500" disabled={busy === "od" + o.id} onClick={() => void decideOrder(o.id, "approve")}>✓ อนุมัติ — ส่งเหรียญ</Button>
                        <Button variant="outline" className="flex-1 border-rose-800/60 text-rose-300 hover:bg-rose-950/40" disabled={busy === "od" + o.id} onClick={() => setRejTarget({ id: o.id })}>ปฏิเสธ…</Button>
                      </div>
                    )
                  })()}
                </DialogContent>
              </Dialog>
            </TabsContent>

            {/* ═══ v9.32 — รายงานรายได้รายเดือน ═══ */}
            <TabsContent value="revenue" className="space-y-5">
              <SectionHead icon={TrendingUp} tone="fuchsia" title="รายงานรายได้รายเดือน" desc="สรุปรายได้จากคำสั่งซื้อที่อนุมัติ แยกตามเดือน ผู้ซื้อ และแพ็กเกจ"
                right={<Button size="sm" variant="ghost" onClick={loadRevenue} className="text-slate-300 hover:bg-slate-800"><RefreshCw className="h-4 w-4 mr-1" /> รีเฟรช</Button>} />
              {!rv ? (
                <Card className="bg-slate-900/70 border-slate-800/80"><CardContent className="py-10"><Loading label="กำลังโหลดรายงานรายได้" /></CardContent></Card>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                    <StatCard icon={CircleDollarSign} tone="emerald" label="รายได้รวม"
                      value={"฿" + rv.totals.revenue.toLocaleString("th-TH")} sub={"อนุมัติ " + rv.totals.n + " รายการ · ผู้ซื้อ " + rv.totals.buyers + " เครื่อง"} />
                    <StatCard icon={Wallet} tone="violet" label={"เดือนนี้ (" + monthLabel(rv.thisMonth.m) + ")"}
                      value={"฿" + rv.thisMonth.revenue.toLocaleString("th-TH")} sub={rv.thisMonth.n + " รายการ · 🪙 " + rv.thisMonth.coins.toLocaleString("th-TH")} />
                    <StatCard icon={rv.prevMonth && rv.thisMonth.revenue < rv.prevMonth.revenue ? ArrowDown : ArrowUp} tone={rv.prevMonth && rv.thisMonth.revenue < rv.prevMonth.revenue ? "rose" : "amber"} label="เทียบเดือนก่อน"
                      value={rv.prevMonth ? pctText(rv.thisMonth.revenue, rv.prevMonth.revenue) : "—"}
                      sub={rv.prevMonth ? "เดือน " + monthLabel(rv.prevMonth.m) + " ทำได้ ฿" + rv.prevMonth.revenue.toLocaleString("th-TH") : "ยังไม่มีข้อมูลเดือนก่อน"} />
                    <StatCard icon={Coins} tone="fuchsia" label="เหรียญขายรวม"
                      value={rv.totals.coins.toLocaleString("th-TH")} sub="จากคำสั่งซื้อที่อนุมัติทั้งหมด" />
                  </div>

                  <div className="grid gap-3 lg:grid-cols-2">
                    <Card className="bg-slate-900/70 border-slate-800/80">
                      <CardHeader className="pb-3">
                        <CardTitle className="text-sm flex items-center gap-2.5">
                          <span className={"h-7 w-7 rounded-lg grid place-items-center ring-1 ring-inset shrink-0 " + TONE.fuchsia}>
                            <TrendingUp className="h-3.5 w-3.5" aria-hidden />
                          </span>
                          รายได้ต่อเดือน
                        </CardTitle>
                      </CardHeader>
                      <CardContent>
                        {rv.months.length ? (
                          <>
                            <SingleBars data={rv.months.map(x => ({ label: monthLabel(x.m), v: x.revenue }))} every={1} />
                            <p className="mt-1.5 text-[11px] text-slate-500">฿ ต่อเดือน — จากคำสั่งซื้อที่อนุมัติ แยกตามเดือนที่ตัดสินใจ</p>
                          </>
                        ) : <EmptyState icon={TrendingUp} title="ยังไม่มีรายได้" desc="จะเริ่มนับเมื่อมีการกดอนุมัติสลิปในแท็บคำสั่งซื้อ" />}
                      </CardContent>
                    </Card>
                    <Card className="bg-slate-900/70 border-slate-800/80">
                      <CardHeader className="pb-3">
                        <CardTitle className="text-sm flex items-center gap-2.5">
                          <span className={"h-7 w-7 rounded-lg grid place-items-center ring-1 ring-inset shrink-0 " + TONE.emerald}>
                            <CalendarCheck2 className="h-3.5 w-3.5" aria-hidden />
                          </span>
                          รายได้ 30 วันล่าสุด
                        </CardTitle>
                      </CardHeader>
                      <CardContent>
                        <SingleBars data={rv.daily30.map(x => ({ label: dayShort(x.d), v: x.revenue }))} every={5} color="#34d399" />
                        <p className="mt-1.5 text-[11px] text-slate-500">฿ ต่อวัน — ช่องโป่งกว้าง = วันนั้นไม่มีรายได้ (แช่เมาส์เพื่อดูยอด)</p>
                      </CardContent>
                    </Card>
                  </div>

                  <Card className="bg-slate-900/70 border-slate-800/80">
                    <CardHeader className="pb-3 border-b border-slate-800/60">
                      <CardTitle className="text-sm font-semibold text-slate-300">สรุปยอดรายเดือน</CardTitle>
                    </CardHeader>
                    <CardContent className="p-0">
                      <div className={SCROLL_CLS + " max-h-[420px]"}>
                        <Table>
                          <TableHeader className="[&_th]:sticky [&_th]:top-0 [&_th]:z-10 [&_th]:bg-slate-950/95 [&_th]:backdrop-blur [&_th]:border-b [&_th]:border-slate-800/80"><TableRow className="border-slate-800/80 bg-slate-950/60 hover:bg-slate-950/60">
                            <TableHead>เดือน</TableHead><TableHead className="text-right">รายการ</TableHead><TableHead className="text-right">รายได้</TableHead><TableHead className="text-right">เหรียญ</TableHead><TableHead className="text-right">ผู้ซื้อ</TableHead>
                          </TableRow></TableHeader>
                          <TableBody className="[&>tr:nth-child(even)]:bg-white/[0.03]">
                            {rv.months.length === 0 && <TableRow className="border-slate-800/80"><TableCell colSpan={5}><EmptyState icon={Wallet} title="ยังไม่มีข้อมูล" desc="ยังไม่มีคำสั่งซื้อที่อนุมัติ — ตรวจสลิปในแท็บคำสั่งซื้อก่อน" /></TableCell></TableRow>}
                            {rv.months.map(x => (
                              <TableRow key={x.m} className={"border-slate-800/80 " + (x.m === rv.thisMonth.m ? "bg-fuchsia-950/20 hover:bg-fuchsia-950/30" : "hover:bg-slate-800/30")}>
                                <TableCell className="text-xs font-semibold text-slate-100">{monthLabel(x.m)}
                                  {x.m === rv.thisMonth.m && <span className="ml-1.5 rounded bg-fuchsia-900/60 px-1 py-px text-[9px] text-fuchsia-200">เดือนนี้</span>}
                                </TableCell>
                                <TableCell className="text-right text-xs text-slate-300 tabular-nums">{x.n}</TableCell>
                                <TableCell className="text-right text-xs font-bold text-emerald-300 tabular-nums">฿{x.revenue.toLocaleString("th-TH")}</TableCell>
                                <TableCell className="text-right text-xs text-amber-200 tabular-nums">🪙 {x.coins.toLocaleString("th-TH")}</TableCell>
                                <TableCell className="text-right text-xs text-slate-300 tabular-nums">{x.buyers}</TableCell>
                              </TableRow>
                            ))}
                            {rv.months.length > 0 && (
                              <TableRow className="border-slate-800/80 bg-slate-950/80">
                                <TableCell className="text-xs font-bold text-slate-200">รวมทั้งหมด</TableCell>
                                <TableCell className="text-right text-xs font-bold text-slate-200 tabular-nums">{rv.totals.n}</TableCell>
                                <TableCell className="text-right text-xs font-bold text-emerald-300 tabular-nums">฿{rv.totals.revenue.toLocaleString("th-TH")}</TableCell>
                                <TableCell className="text-right text-xs font-bold text-amber-200 tabular-nums">🪙 {rv.totals.coins.toLocaleString("th-TH")}</TableCell>
                                <TableCell className="text-right text-xs font-bold text-slate-200 tabular-nums">{rv.totals.buyers}</TableCell>
                              </TableRow>
                            )}
                          </TableBody>
                        </Table>
                      </div>
                    </CardContent>
                  </Card>

                  <div className="grid gap-3 lg:grid-cols-2">
                    <Card className="bg-slate-900/70 border-slate-800/80">
                      <CardHeader className="pb-3">
                        <CardTitle className="text-sm flex items-center gap-2.5">
                          <span className={"h-7 w-7 rounded-lg grid place-items-center ring-1 ring-inset shrink-0 " + TONE.emerald}>
                            <CircleDollarSign className="h-3.5 w-3.5" aria-hidden />
                          </span>
                          ผู้ซื้อสูงสุด {rv.tops.length} ราย
                        </CardTitle>
                      </CardHeader>
                      <CardContent className="space-y-3">
                        {rv.tops.length === 0 && <EmptyState icon={CircleDollarSign} title="ยังไม่มีผู้ซื้อ" desc="ยังไม่มีคำสั่งซื้อที่อนุมัติ" />}
                        {rv.tops.map((t, i) => (
                          <HBar key={t.cid} label={(i + 1) + ". " + (t.name || "(ไม่มีชื่อ)") + " · " + t.n + " ครั้ง"} value={t.revenue} max={rv.tops[0].revenue} color="bg-emerald-500" />
                        ))}
                      </CardContent>
                    </Card>
                    <Card className="bg-slate-900/70 border-slate-800/80">
                      <CardHeader className="pb-3">
                        <CardTitle className="text-sm flex items-center gap-2.5">
                          <span className={"h-7 w-7 rounded-lg grid place-items-center ring-1 ring-inset shrink-0 " + TONE.fuchsia}>
                            <Package className="h-3.5 w-3.5" aria-hidden />
                          </span>
                          แยกตามแพ็กเกจ
                        </CardTitle>
                      </CardHeader>
                      <CardContent className="space-y-3">
                        {rv.pkgs.length === 0 && <EmptyState icon={Package} title="ยังไม่มีข้อมูล" desc="ยังไม่มีคำสั่งซื้อที่อนุมัติ" />}
                        {rv.pkgs.map((p, i) => (
                          <HBar key={p.pkg} label={p.label + " · " + p.n + " รายการ"} value={p.revenue} max={rv.pkgs[0].revenue} color="bg-fuchsia-500" />
                        ))}
                      </CardContent>
                    </Card>
                  </div>
                  {/* ═══ v9.33 — แยกช่องทางรายได้ + ชำระเงิน EasyDonate ═══ */}
                  <div className="grid gap-3 lg:grid-cols-2">
                    <Card className="bg-slate-900/70 border-slate-800/80">
                      <CardHeader className="pb-3">
                        <CardTitle className="text-sm flex items-center gap-2.5">
                          <span className={"h-7 w-7 rounded-lg grid place-items-center ring-1 ring-inset shrink-0 " + TONE.violet}>
                            <Wallet className="h-3.5 w-3.5" aria-hidden />
                          </span>
                          แยกตามช่องทางชำระเงิน
                        </CardTitle>
                      </CardHeader>
                      <CardContent className="space-y-3">
                        <HBar label={"📱 QR PromptPay + สลิป · " + rv.channels.qr.n + " รายการ"} value={rv.channels.qr.revenue} max={Math.max(rv.channels.qr.revenue, rv.channels.easydonate.revenue, 1)} color="bg-violet-500" />
                        <HBar label={"💠 EasyDonate · " + rv.channels.easydonate.n + " รายการ"} value={rv.channels.easydonate.revenue} max={Math.max(rv.channels.qr.revenue, rv.channels.easydonate.revenue, 1)} color="bg-sky-400" />
                        <p className="text-[11px] text-slate-500">QR = ฿{rv.channels.qr.revenue.toLocaleString("th-TH")} · EasyDonate = ฿{rv.channels.easydonate.revenue.toLocaleString("th-TH")} (นับเฉพาะคำสั่งซื้อที่อนุมัติ)</p>
                      </CardContent>
                    </Card>
                    <Card className="bg-slate-900/70 border-slate-800/80">
                      <CardHeader className="pb-3">
                        <CardTitle className="text-sm flex items-center gap-2.5">
                          <span className={"h-7 w-7 rounded-lg grid place-items-center ring-1 ring-inset shrink-0 " + TONE.emerald}>
                            <HeartHandshake className="h-3.5 w-3.5" aria-hidden />
                          </span>
                          ชำระเงินผ่าน EasyDonate (ซิงก์แล้ว)
                        </CardTitle>
                      </CardHeader>
                      <CardContent className="grid grid-cols-2 gap-3">
                        <div className="rounded-xl bg-slate-950/60 p-3 ring-1 ring-inset ring-slate-800">
                          <p className="text-[10px] text-slate-500">รวมยอดชำระเงิน</p>
                          <p className="text-lg font-bold text-emerald-300">฿{rv.ed.sum.toLocaleString("th-TH")}</p>
                          <p className="text-[10px] text-slate-500">{rv.ed.donations} รายการจาก easydonate.app</p>
                        </div>
                        <div className="rounded-xl bg-slate-950/60 p-3 ring-1 ring-inset ring-slate-800">
                          <p className="text-[10px] text-slate-500">จับคู่ / ยังไม่ผูก</p>
                          <p className="text-lg font-bold text-slate-100">{rv.ed.matched} / {rv.ed.unmatched}</p>
                          <p className="text-[10px] text-slate-500">ยังไม่ผูก = ดูได้ในแท็บ EasyDonate</p>
                        </div>
                      </CardContent>
                    </Card>
                  </div>
                  <p className="text-[11px] text-slate-500">รายงานนับเฉพาะคำสั่งซื้อสถานะ &quot;อนุมัติแล้ว&quot; · จัดกลุ่มตามเวลาที่แอดมินตัดสินใจ (decidedAt) · การลบคำสั่งซื้อในแท็บคำสั่งซื้อจะทำให้ยอดในรายงานนี้ลดลงด้วย</p>
                </>
              )}
            </TabsContent>

            {/* ═══ v9.33 — EasyDonate ═══ */}
            <TabsContent value="easydonate" className="space-y-5">
              <SectionHead icon={HeartHandshake} tone="emerald" title="EasyDonate" desc="ช่องทางชำระเงินอัตโนมัติ — ผู้เล่นชำระผ่านหน้าชำระเงิน easydonate.app (PromptPay/TrueMoney) ระบบซิงก์รายการแล้วจับคู่คำสั่งซื้อส่งเหรียญเอง"
                right={<div className="flex gap-2">
                  <Button size="sm" variant="ghost" onClick={loadEd} className="text-slate-300 hover:bg-slate-800"><RefreshCw className="h-4 w-4 mr-1" /> รีเฟรช</Button>
                  <Button size="sm" className={BTN_GRAD} disabled={busy === "edsync" || !!ed && !ed.configured} onClick={() => void syncEdNow()}>
                    <RefreshCw className={"h-4 w-4 mr-1 " + (busy === "edsync" ? "animate-spin" : "")} aria-hidden /> ซิงก์ทันที
                  </Button>
                </div>} />
              {!ed ? (
                <Card className="bg-slate-900/70 border-slate-800/80"><CardContent className="py-10"><Loading label="กำลังเชื่อมต่อ EasyDonate" /></CardContent></Card>
              ) : !ed.configured ? (
                <Card className="bg-slate-900/70 border-slate-800/80"><CardContent className="py-10">
                  <EmptyState icon={HeartHandshake} title="ยังไม่ตั้งค่า API key" desc={ed.hint || "ใส่ EASYDONATE_API_KEY ใน .env ของเซิร์ฟเวอร์ก่อน"} />
                </CardContent></Card>
              ) : (
                <>
                  <Card className={"bg-gradient-to-br border " + (ed.connected ? "from-emerald-950/50 to-slate-900/70 border-emerald-800/40" : "from-rose-950/50 to-slate-900/70 border-rose-800/40")}>
                    <CardContent className="p-5 flex flex-wrap items-center justify-between gap-4">
                      <div className="min-w-0">
                        <p className="text-[11px] text-slate-400">สถานะการเชื่อมต่อ api.easydonate.app</p>
                        <p className="text-xl font-bold text-white leading-tight flex items-center gap-2">
                          {ed.connected ? "✅ เชื่อมต่อแล้ว" : "❌ เชื่อมต่อไม่ได้"}
                          {ed.account && <span className="text-sm font-medium text-slate-300">@{ed.account.username}{ed.account.displayName && ed.account.displayName !== ed.account.username ? " (" + ed.account.displayName + ")" : ""}</span>}
                        </p>
                        <p className="text-[11px] text-slate-500 mt-1 font-mono">key {ed.key || "—"}{ed.donateUrl ? " · " : ""}{ed.donateUrl && <a href={ed.donateUrl} target="_blank" rel="noreferrer" className="text-emerald-300 underline decoration-dotted">หน้าชำระเงิน {ed.donateUrl.replace("https://", "")} ↗</a>}</p>
                        {ed.lastError && <p className="text-[11px] text-rose-300 mt-1" title={ed.lastError}>⚠️ {ed.lastError}</p>}
                      </div>
                      {ed.sync && (
                        <div className="text-[11px] text-slate-400 max-w-[300px]">
                          <p>ซิงก์ล่าสุด: ดึง {ed.sync.fetched} · เพิ่ม {ed.sync.inserted} · จับคู่ {ed.sync.matched}{!ed.sync.ok ? " · ⚠️ " + (ed.sync.error || "") : ""}</p>
                          <p className="text-slate-500">ระบบซิงก์อัตโนมัติเมื่อมีออเดอร์รอจับคู่ (ช่องว่าง ≥60 วิ)</p>
                        </div>
                      )}
                    </CardContent>
                  </Card>

                  {ed.totals && (
                    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                      <StatCard icon={CircleDollarSign} tone="emerald" label="ยอดชำระเงินรวม" value={"฿" + ed.totals.sum.toLocaleString("th-TH")} sub={ed.totals.donations + " รายการจาก EasyDonate"} />
                      <StatCard icon={CheckCircle2} tone="violet" label="จับคู่สำเร็จ" value={ed.totals.matched.toLocaleString("th-TH")} sub={"ส่งเหรียญแล้ว ฿" + (ed.totals.matchedSum || 0).toLocaleString("th-TH")} />
                      <StatCard icon={Clock3} tone="amber" label="ยังไม่ผูกออเดอร์" value={ed.totals.unmatched.toLocaleString("th-TH")} sub="รายการชำระเงินที่ยังไม่ตรงกับคำสั่งซื้อ" />
                      <StatCard icon={ReceiptText} tone="fuchsia" label="ออเดอร์ ED รอจับคู่" value={ed.totals.pendingOrders.toLocaleString("th-TH")} sub="คำสั่งซื้อ payVia=EasyDonate ที่ยัง pending" />
                    </div>
                  )}

                  <Card className="bg-slate-900/70 border-slate-800/80">
                    <CardHeader className="pb-3 border-b border-slate-800/60">
                      <CardTitle className="text-sm font-semibold text-slate-300">รายการชำระเงินล่าสุด (ซิงก์จาก EasyDonate)</CardTitle>
                    </CardHeader>
                    <CardContent className="p-0">
                      <div className={SCROLL_CLS + " max-h-[480px]"}>
                        <Table>
                          <TableHeader className="[&_th]:sticky [&_th]:top-0 [&_th]:z-10 [&_th]:bg-slate-950/95 [&_th]:backdrop-blur [&_th]:border-b [&_th]:border-slate-800/80"><TableRow className="bg-slate-950/60 hover:bg-slate-950/60">
                            <TableHead>เวลา</TableHead><TableHead>ผู้ชำระเงิน</TableHead><TableHead>จำนวน</TableHead><TableHead>ช่องทาง</TableHead><TableHead>การจับคู่</TableHead>
                          </TableRow></TableHeader>
                          <TableBody className="[&>tr:nth-child(even)]:bg-white/[0.03]">
                            {(ed.recent || []).length === 0 && (
                              <TableRow><TableCell colSpan={5}><EmptyState icon={HeartHandshake} title="ยังไม่มีรายการชำระเงิน" desc="เมื่อมีผู้เล่นชำระเงินผ่านหน้า EasyDonate รายการจะถูกซิงก์เข้ามาที่นี่อัตโนมัติ (หรือกด ซิงก์ทันที เพื่อตรวจเดี๋ยวนั้น)" /></TableCell></TableRow>
                            )}
                            {(ed.recent || []).map(d => {
                              const thb = Math.round(d.amount)
                              const cand = !d.matchedOrderId && od ? od.orders.find(o => o.payVia === "easydonate" && o.status === "pending" && o.priceThb === thb) || null : null
                              return (
                                <TableRow key={d.id}>
                                  <TableCell className="text-xs text-slate-400 whitespace-nowrap">{fmtTime(d.donatedAt || d.syncedAt)}</TableCell>
                                  <TableCell>
                                    <p className="truncate text-xs font-medium text-slate-200">{d.name || "(ไม่ระบุชื่อ)"}</p>
                                    {d.message && <p className="max-w-[200px] truncate text-[10px] text-slate-500" title={d.message}>💬 {d.message}</p>}
                                    <p className="font-mono text-[10px] text-slate-600">{d.extId.slice(0, 14)}…</p>
                                  </TableCell>
                                  <TableCell className="whitespace-nowrap text-xs"><span className="font-bold text-emerald-300">฿{d.amount.toLocaleString("th-TH")}</span><span className="text-slate-500"> {d.currency}</span></TableCell>
                                  <TableCell className="text-xs text-slate-300">{d.channel || "—"}</TableCell>
                                  <TableCell>
                                    {d.matchedOrderId ? (
                                      <Badge variant="outline" className="border-emerald-700/60 text-emerald-300">✅ ออเดอร์ #{d.matchedOrderId}</Badge>
                                    ) : cand ? (
                                      <Button size="sm" className="h-7 bg-emerald-600 px-2.5 text-[11px] text-white hover:bg-emerald-500" disabled={busy === "edbind" + d.id} onClick={() => void bindEd(d, cand.id)} title="อนุมัติคำสั่งซื้อนี้ด้วยรายการชำระเงินรายการนี้">
                                        ผูกกับ #{cand.id} (฿{cand.priceThb})
                                      </Button>
                                    ) : (
                                      <span className="text-[11px] text-amber-300">ยังไม่ผูก{od && od.orders.some(o => o.payVia === "easydonate" && o.status === "pending") ? " — ยอดไม่ตรงออเดอร์ที่รอ" : ""}</span>
                                    )}
                                  </TableCell>
                                </TableRow>
                              )
                            })}
                          </TableBody>
                        </Table>
                      </div>
                    </CardContent>
                  </Card>
                  <p className="text-[11px] text-slate-500">การจับคู่อัตโนมัติ: จำนวนเงินที่ชำระ (ปัดเป็นบาท) ต้องเท่ากับราคาของคำสั่งซื้อ payVia=EasyDonate ที่ยังรอ · อนุมัติแล้วสร้างการส่งเหรียญทันที (≤45 วิ) เข้าบันทึกกิจกรรมทุกครั้ง · ปุ่ม &quot;ผูกกับ #id&quot; = อนุมัติด้วยมือเมื่อยอดชำระเงินตรงกับออเดอร์ที่รอ</p>
                </>
              )}
            </TabsContent>

            {/* ═══ OTA ═══ */}
            <TabsContent value="ota" className="space-y-5">
              <SectionHead icon={Rocket} tone="violet" title="อัปเดต OTA" desc="เวอร์ชันที่เสิร์ฟและประวัติการเผยแพร่" />
              {!ota ? (
                <Card className="bg-slate-900/70 border-slate-800/80"><CardContent className="py-10"><Loading label="กำลังโหลดสถานะ OTA" /></CardContent></Card>
              ) : (
                <>
                  <Card className="bg-gradient-to-br from-violet-950/50 to-slate-900/70 border-violet-800/40">
                    <CardContent className="p-5 flex flex-wrap items-center justify-between gap-4">
                      <div className="min-w-0">
                        <p className="text-[11px] text-slate-400">อัปเดตที่เสิร์ฟอยู่ตอนนี้</p>
                        <p className="text-3xl font-bold text-white leading-tight">v{ota.manifest?.version ?? "—"}</p>
                        <p className="text-xs text-slate-300 mt-1.5 max-w-xl">{ota.manifest?.notes || "—"}</p>
                      </div>
                      <div className="text-[11px] text-slate-500 font-mono break-all max-w-[340px] space-y-1">
                        <p className="truncate">{ota.puburl}/{ota.manifest?.html?.url ?? "index.html"}</p>
                        <p className="truncate">{ota.puburl}/{ota.manifest?.apk?.url ?? "RPS-App.apk"}</p>
                      </div>
                    </CardContent>
                  </Card>

                  <Card className="bg-slate-900/70 border-slate-800/80">
                    <CardHeader className="pb-3">
                      <CardTitle className="text-sm flex items-center gap-2.5">
                        <span className={"h-7 w-7 rounded-lg grid place-items-center ring-1 ring-inset shrink-0 " + TONE.emerald}>
                          <Send className="h-3.5 w-3.5" aria-hidden />
                        </span>
                        สั่งประกาศ
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      <div className="flex flex-wrap gap-2">
                        <Button size="sm" disabled={busy === "pointer"} onClick={doPointer} className={BTN_GRAD}>
                          {busy === "pointer" ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Send className="h-4 w-4 mr-1" />}
                          ประกาศ pointer (เร็ว)
                        </Button>
                        <Button size="sm" variant="outline" disabled={busy === "deploy"} onClick={() => setShowDeploy(true)}
                          className="border-violet-500/50 text-violet-200 hover:bg-violet-950/50">
                          <Rocket className="h-4 w-4 mr-1" /> Deploy เต็มรูปแบบ
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => loadOta()} className="text-slate-300 hover:bg-slate-800">
                          <RefreshCw className="h-4 w-4 mr-1" /> รีเฟรช
                        </Button>
                      </div>
                      <p className="text-[11px] text-slate-500">pointer เร็ว = ยิง ntfy ประกาศ URL manifest เดิมซ้ำ (ใช้เมื่อไฟล์บนเซิร์ฟเวอร์ถูกต้องแล้ว) · deploy เต็ม = รันไปป์ไลน์ 6 ขั้นทั้งหมด</p>
                    </CardContent>
                  </Card>

                  <Card className="bg-slate-900/70 border-slate-800/80">
                    <CardHeader className="pb-2"><CardTitle className="text-sm">ประวัติการเผยแพร่</CardTitle></CardHeader>
                    <CardContent>
                      {ota.history.length === 0 && <EmptyState icon={Rocket} title="ยังไม่มีประวัติ" desc="เริ่มนับจากที่ประกาศผ่านแดชบอร์ด" />}
                      <div className="space-y-0">
                        {ota.history.map((h, i) => (
                          <div key={h.id} className="relative flex gap-3 pb-4 last:pb-0">
                            {i < ota.history.length - 1 && <span className="absolute left-[7px] top-5 bottom-0 w-px bg-slate-800" aria-hidden />}
                            <span className={"mt-1.5 h-[15px] w-[15px] rounded-full ring-4 shrink-0 " + (h.action.includes("fail") ? "bg-rose-500 ring-rose-950" : h.action === "publish.pointer" ? "bg-emerald-500 ring-emerald-950" : "bg-violet-500 ring-violet-950")} aria-hidden />
                            <div className="min-w-0 flex-1 rounded-lg border border-slate-800 bg-slate-950/60 p-2.5">
                              <div className="flex items-center justify-between gap-2 flex-wrap">
                                <span className="text-xs font-semibold text-slate-200">{ACTION_TH[h.action] || h.action}</span>
                                <span className="text-[11px] text-slate-500">{fmtTime(h.createdAt)}</span>
                              </div>
                              <p className="text-[11px] text-slate-400 whitespace-pre-wrap mt-1 line-clamp-3">{h.detail}</p>
                            </div>
                          </div>
                        ))}
                      </div>
                    </CardContent>
                  </Card>
                </>
              )}
            </TabsContent>

            {/* ═══ ไฟล์ ═══ */}
            <TabsContent value="files" className="space-y-5">
              <SectionHead icon={Database} tone="violet" title="ไฟล์เซิร์ฟเวอร์" desc="เทียบไฟล์ที่เสิร์ฟกับต้นทางในเครื่อง" />
              <Card className="bg-slate-900/70 border-slate-800/80">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm flex items-center gap-2.5">
                    <span className={"h-7 w-7 rounded-lg grid place-items-center ring-1 ring-inset shrink-0 " + TONE.violet}>
                      <Database className="h-3.5 w-3.5" aria-hidden />
                    </span>
                    ไฟล์ใน public/ เทียบต้นทางใน download/
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  {!ov ? <Loading /> : (
                    <Table>
                      <TableHeader><TableRow className="border-slate-800/80 bg-slate-950/60 hover:bg-slate-950/60"><TableHead>ไฟล์</TableHead><TableHead>ขนาด</TableHead><TableHead className="hidden sm:table-cell">แก้ไข</TableHead><TableHead>md5</TableHead><TableHead>ต้นทาง</TableHead></TableRow></TableHeader>
                      <TableBody className="[&>tr:nth-child(even)]:bg-white/[0.03]">
                        {ov.files.map(f => (
                          <TableRow key={f.name} className="border-slate-800/80 hover:bg-slate-800/30">
                            <TableCell className="font-mono text-xs text-slate-200">{f.name}</TableCell>
                            <TableCell className="text-xs text-slate-300 whitespace-nowrap">{fmtSize(f.size)}</TableCell>
                            <TableCell className="hidden sm:table-cell text-xs text-slate-400 whitespace-nowrap">{fmtTime(f.mtime)}</TableCell>
                            <TableCell className="text-[11px] font-mono text-slate-500">{f.md5.slice(0, 8)}…</TableCell>
                            <TableCell>
                              {f.matchSource === null
                                ? <Badge variant="outline" className="border-slate-700 text-slate-400">ไม่มีต้นทาง</Badge>
                                : f.matchSource
                                  ? <Badge className="bg-emerald-600/20 text-emerald-300 border border-emerald-700/50">ตรงกัน</Badge>
                                  : <Badge className="bg-amber-600/20 text-amber-300 border border-amber-700/50">ต่างกัน</Badge>}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  )}
                  <p className="text-[11px] text-slate-500 mt-3">ต้นทาง = download/ (ไฟล์ที่พัฒนาไว้) — deploy_publish.sh จะคัดลอกมาไว้ที่ public/ เสมอ ถ้าต่างกันแปลว่ามีการเปลี่ยนหลัง deploy</p>
                </CardContent>
              </Card>
            </TabsContent>

            {/* ═══ บันทึก ═══ */}
            <TabsContent value="audit" className="space-y-5">
              <SectionHead icon={ScrollText} tone="violet" title="บันทึกกิจกรรม" desc="ประวัติการใช้งานของแอดมินทั้งหมด"
                right={<div className="flex items-center gap-2">
                  <div className="relative w-full sm:w-56">
                    <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-500 pointer-events-none" aria-hidden />
                    <Input value={qAudit} onChange={e => setQAudit(e.target.value)} placeholder="ค้นหากิจกรรม / ip…"
                      className="h-8 bg-slate-950 border-slate-700 text-xs pl-8" />
                  </div>
                  <Button size="sm" variant="ghost" onClick={loadAudit} className="text-slate-300 hover:bg-slate-800"><RefreshCw className="h-4 w-4 mr-1" /> รีเฟรช</Button>
                </div>} />
              <Card className="bg-slate-900/70 border-slate-800/80">
                <CardContent className="pt-4">
                  {!au ? <Loading /> : (
                    <div className={SCROLL_CLS + " max-h-[480px]"}>
                      <div className="space-y-2">
                        {au.rows.length === 0 && <EmptyState icon={ScrollText} title="ยังไม่มีกิจกรรม" desc="การทำงานของแอดมินจะถูกบันทึกไว้ที่นี่" />}
                        {au.rows.length > 0 && auditRows.length === 0 && <p className="py-4 text-center text-xs text-slate-500">ไม่พบกิจกรรมที่ตรงกับคำค้นหา</p>}
                        {auditRows.map(r => (
                          <div key={r.id} className="flex items-start gap-3 rounded-lg border border-slate-800 bg-slate-950/60 p-2.5">
                            <span className={"shrink-0 text-[10px] font-bold px-2 py-1 rounded-md ring-1 ring-inset whitespace-nowrap " + TONE[actionTone(r.action)]}>
                              {ACTION_TH[r.action] || r.action}
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-2 flex-wrap">
                                <span className={"text-xs font-semibold " + (r.action.includes("fail") ? "text-rose-300" : "text-slate-100")}>
                                  {ACTION_TH[r.action] || r.action}
                                </span>
                                <span className="text-[11px] text-slate-500">{fmtTime(r.createdAt)}</span>
                              </div>
                              {r.detail && <p className="text-[11px] text-slate-400 whitespace-pre-wrap mt-0.5 break-all line-clamp-3">{r.detail}</p>}
                            </div>
                            {r.ip && <span className="text-[10px] font-mono text-slate-600 shrink-0">{r.ip}</span>}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        </main>

        <footer className="mt-auto border-t border-slate-800/80 py-4 text-center text-[11px] text-slate-600">
          แดชบอร์ดแอดมิน · เป่ายิ้งฉุบ · เข้าถึงได้เฉพาะผู้ดูแลระบบ
        </footer>
      </div>

      <PasswordDialog open={showPwd} onOpenChange={setShowPwd} />
      <DeployDialog open={showDeploy} onOpenChange={setShowDeploy} busy={busy === "deploy"} version={ov?.manifest?.version ?? ""} onConfirm={doDeploy} />
      <GrantDialog open={!!grantTarget} onOpenChange={o => { if (!o) setGrantTarget(null) }} target={grantTarget} onDone={loadPlayers} />
      <RejectDialog open={!!rejTarget} onOpenChange={o => { if (!o) setRejTarget(null) }} busy={busy !== null} onConfirm={note => { const id = rejTarget?.id; if (id) void decideOrder(id, "reject", note); setRejTarget(null) }} />
      {/* v9.32 — กล่องยืนยันลบคำสั่งซื้อ/สลิป และลบผู้เล่น */}
      <ConfirmDialog open={!!delOrderTarget} onOpenChange={o => { if (!o) setDelOrderTarget(null) }}
        title={"ลบคำสั่งซื้อ #" + (delOrderTarget?.id ?? "") + "?"}
        desc={delOrderTarget?.status === "approved"
          ? "คำสั่งซื้อของ " + (delOrderTarget?.name ?? "") + " (฿" + (delOrderTarget?.priceThb ?? 0) + ") อนุมัติและส่งเหรียญไปแล้ว — เหรียญไม่ถูกเรียกคืน แต่ลบบันทึก/สลิปแล้วรายได้ในรายงานรายเดือนจะลดลง"
          : "ลบสลิปและบันทึกคำสั่งซื้อของ " + (delOrderTarget?.name ?? "") + " (฿" + (delOrderTarget?.priceThb ?? 0) + ") ออกจากระบบถาวร — ผู้เล่นจะไม่เห็นรายการนี้และสั่งซื้อใหม่ได้"}
        confirmText="ลบคำสั่งซื้อ" busy={busy === "delod"} onConfirm={() => void deleteOrder()} />
      <ConfirmDialog open={!!delPlayerTarget} onOpenChange={o => { if (!o) setDelPlayerTarget(null) }}
        title={"ลบผู้เล่น \"" + (delPlayerTarget?.name ?? "") + "\"?"}
        desc={"ลบโปรไฟล์ เหรียญ เลเวล และข้อมูลกิจกรรมทั้งหมดของเครื่อง " + (delPlayerTarget?.cid ?? "") + (delPlayerTarget?.online ? " (กำลังออนไลน์!)" : "") + " · คำสั่งซื้อเก่าเก็บไว้เป็นหลักฐานการเงิน · เครื่องเดียวกันเปิดเกมใหม่จะได้โปรไฟล์เปล่าใหม่"}
        confirmText="ลบผู้เล่น" busy={busy === "delpl"} onConfirm={() => void deletePlayer()} />
    </div>
  )
}

/* ═══ คอมโพเนนต์ย่อย ═══ */

/* ═══ v9.30 — แถบ "สิ่งที่ต้องทำ" บนภาพรวม: เห็นงานค้าง กดไปแก้ได้ทันที ═══ */
function ActionStrip({ pend, synced, onGo }: { pend: number; synced: boolean | null; onGo: (v: string) => void }) {
  const tasks: { k: string; icon: IconType; text: string; cls: string }[] = []
  if (pend > 0) tasks.push({ k: "orders", icon: ReceiptText, text: `มีสลิปรอตรวจ ${pend} รายการ — กดไปตรวจ`, cls: "border-amber-700/50 bg-amber-950/30 text-amber-200 hover:bg-amber-950/50" })
  if (synced === false) tasks.push({ k: "files", icon: FileWarning, text: "มีไฟล์เซิร์ฟเวอร์ไม่ตรงต้นทาง — ตรวจที่แท็บไฟล์", cls: "border-rose-800/50 bg-rose-950/30 text-rose-200 hover:bg-rose-950/50" })
  if (tasks.length === 0) return (
    <div className="flex items-center gap-2 rounded-xl border border-emerald-800/40 bg-emerald-950/20 px-3.5 py-2.5 text-xs text-emerald-200">
      <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden />
      ทุกอย่างเรียบร้อย — ไม่มีงานค้างที่ต้องจัดการตอนนี้
    </div>
  )
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-slate-400">
        <ClipboardList className="h-3.5 w-3.5" aria-hidden /> สิ่งที่ต้องทำ
      </span>
      {tasks.map(t => (
        <button key={t.k} onClick={() => onGo(t.k)}
          className={"inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors " + t.cls}>
          <t.icon className="h-4 w-4 shrink-0" aria-hidden /> {t.text} <span aria-hidden>→</span>
        </button>
      ))}
    </div>
  )
}

function StatCard({ icon: Ic, tone, label, value, sub }: { icon: IconType; tone: Tone; label: string; value: string; sub?: string }) {
  return (
    <Card className="bg-slate-900/70 border-slate-800/80 transition-all hover:-translate-y-0.5 hover:border-slate-700/90 hover:shadow-lg hover:shadow-violet-950/20">
      <CardContent className="p-4">
        <span className={"h-9 w-9 rounded-lg grid place-items-center ring-1 ring-inset " + TONE[tone]}>
          <Ic className="h-4 w-4" aria-hidden />
        </span>
        <p className="mt-2.5 text-[11px] font-medium tracking-wide text-slate-500">{label}</p>
        <p className="text-xl sm:text-2xl font-bold text-slate-50 truncate tabular-nums">{value}</p>
        {sub && <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-2">{sub}</p>}
      </CardContent>
    </Card>
  )
}

function SectionHead({ icon: Ic, tone, title, desc, right }: { icon: IconType; tone: Tone; title: string; desc: string; right?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-3 min-w-0">
        <span className={"h-10 w-10 rounded-xl grid place-items-center ring-1 ring-inset shrink-0 " + TONE[tone]}>
          <Ic className="h-5 w-5" aria-hidden />
        </span>
        <div className="min-w-0">
          <h2 className="text-base font-bold leading-tight">{title}</h2>
          <p className="text-[11px] text-slate-400 truncate">{desc}</p>
        </div>
      </div>
      {right}
    </div>
  )
}

function Loading({ label = "กำลังโหลด" }: { label?: string }) {
  return (
    <span className="flex items-center justify-center gap-2 text-xs text-slate-500 py-2">
      <Loader2 className="h-4 w-4 animate-spin text-violet-400" aria-hidden /> {label}…
    </span>
  )
}

function EmptyState({ icon: Ic, title, desc }: { icon: IconType; title: string; desc: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-1.5 py-6 text-center">
      <span className="h-11 w-11 rounded-full bg-slate-800/80 grid place-items-center text-slate-500">
        <Ic className="h-5 w-5" aria-hidden />
      </span>
      <p className="text-xs font-semibold text-slate-300">{title}</p>
      <p className="text-[11px] text-slate-500 max-w-[280px]">{desc}</p>
    </div>
  )
}

/* ═══ v9.32 — กล่องยืนยันทั่วไป (ลบผู้เล่น / ลบคำสั่งซื้อ) — กันกดพลาดทุกขั้น ═══ */
function ConfirmDialog({ open, onOpenChange, title, desc, confirmText, busy, onConfirm }: {
  open: boolean; onOpenChange: (o: boolean) => void; title: string; desc: string; confirmText: string; busy: boolean; onConfirm: () => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md border-slate-800 bg-slate-900">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-slate-100"><Trash2 className="h-4 w-4 shrink-0 text-rose-400" aria-hidden />{title}</DialogTitle>
          <DialogDescription className="text-slate-400">{desc}</DialogDescription>
        </DialogHeader>
        <div className="flex gap-2">
          <Button className="flex-1 bg-rose-600 text-white hover:bg-rose-500" disabled={busy} onClick={onConfirm}>
            {busy ? <Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> : <Trash2 className="h-4 w-4 mr-1.5" />}{confirmText}
          </Button>
          <Button variant="outline" className="border-slate-700 text-slate-300 hover:bg-slate-800" disabled={busy} onClick={() => onOpenChange(false)}>ยกเลิก</Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}

/* ═══ v9.32 — กราฟแท่งชุดเดียว SVG (รายได้ต่อเดือน / ต่อวัน) — ไม่พึ่ง lib ภายนอก ═══ */
function SingleBars({ data, every = 1, color = "#d946ef" }: { data: { label: string; v: number }[]; every?: number; color?: string }) {
  const W = 720, H = 180, PAD_L = 40, PAD_B = 26, PAD_T = 8
  const max = Math.max(1, ...data.map(d => d.v))
  const bw = (W - PAD_L - 8) / Math.max(1, data.length)
  const y = (v: number) => PAD_T + (H - PAD_T - PAD_B) * (1 - v / max)
  const ticks = [0, max / 2, max]
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-40" role="img" aria-label="กราฟรายได้">
      {ticks.map((t, i) => (
        <g key={i}>
          <line x1={PAD_L} x2={W - 4} y1={y(t)} y2={y(t)} stroke="#334155" strokeWidth="1" strokeDasharray={i === 0 ? "" : "3 4"} />
          <text x={PAD_L - 6} y={y(t) + 3} fontSize="9" fill="#64748b" textAnchor="end">{t >= 1000 ? (Math.round(t / 100) / 10).toFixed(1) + "k" : Math.round(t)}</text>
        </g>
      ))}
      {data.map((d, i) => {
        const cx = PAD_L + i * bw + bw / 2
        const cw = Math.max(4, bw * 0.52)
        return (
          <g key={d.label + "-" + i}>
            <rect x={cx - cw / 2} y={y(d.v)} width={cw} height={Math.max(1, H - PAD_B - y(d.v))} rx="2" fill={color} opacity={d.v === 0 ? 0.22 : 1}>
              <title>{`${d.label} · ฿${d.v.toLocaleString("th-TH")}`}</title>
            </rect>
            {i % every === 0 && <text x={cx} y={H - 8} fontSize="9" fill="#64748b" textAnchor="middle">{d.label}</text>}
          </g>
        )
      })}
    </svg>
  )
}

function HBar({ label, value, max, color }: { label: string; value: number; max: number; color: string }) {
  const pct = Math.round((value / Math.max(1, max)) * 100)
  return (
    <div>
      <div className="flex justify-between text-[11px] text-slate-400 mb-1">
        <span>{label}</span><span className="text-slate-200 font-semibold">{value}</span>
      </div>
      <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
        <div className={"h-full rounded-full transition-all " + color} style={{ width: pct + "%" }} />
      </div>
    </div>
  )
}

/** กราฟแท่งคู่ SVG — ไม่พึ่ง lib ภายนอก */
function BarsChart({ data, legend }: { data: { label: string; a: number; b: number }[]; legend: [string, string] | string[] }) {
  const W = 720, H = 180, PAD_L = 30, PAD_B = 26, PAD_T = 8
  const max = Math.max(1, ...data.flatMap(d => [d.a, d.b]))
  const bw = (W - PAD_L - 8) / Math.max(1, data.length)
  const y = (v: number) => PAD_T + (H - PAD_T - PAD_B) * (1 - v / max)
  const ticks = [0, max / 2, max]
  return (
    <div>
      <div className="flex gap-4 text-[11px] text-slate-400 mb-1">
        <span className="inline-flex items-center gap-1"><i className="h-2 w-2 rounded-sm bg-violet-500 inline-block" />{legend[0]}</span>
        <span className="inline-flex items-center gap-1"><i className="h-2 w-2 rounded-sm bg-emerald-500 inline-block" />{legend[1]}</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-40" role="img" aria-label="กราฟรายวัน">
        {ticks.map((t, i) => (
          <g key={i}>
            <line x1={PAD_L} x2={W - 4} y1={y(t)} y2={y(t)} stroke="#334155" strokeWidth="1" strokeDasharray={i === 0 ? "" : "3 4"} />
            <text x={PAD_L - 6} y={y(t) + 3} fontSize="9" fill="#64748b" textAnchor="end">{Math.round(t)}</text>
          </g>
        ))}
        {data.map((d, i) => {
          const x0 = PAD_L + i * bw
          const cw = Math.max(3, bw * 0.3)
          return (
            <g key={d.label}>
              <rect x={x0 + bw * 0.16} y={y(d.a)} width={cw} height={Math.max(1, H - PAD_B - y(d.a))} rx="2" fill="#8b5cf6">
                <title>{`${d.label} · ${legend[0]}: ${d.a}`}</title>
              </rect>
              <rect x={x0 + bw * 0.16 + cw + 2} y={y(d.b)} width={cw} height={Math.max(1, H - PAD_B - y(d.b))} rx="2" fill="#10b981">
                <title>{`${d.label} · ${legend[1]}: ${d.b}`}</title>
              </rect>
              {(i % Math.ceil(data.length / 7) === 0) && (
                <text x={x0 + bw / 2} y={H - 8} fontSize="9" fill="#64748b" textAnchor="middle">{d.label}</text>
              )}
            </g>
          )
        })}
      </svg>
    </div>
  )
}

function LoginScreen({ onOk }: { onOk: () => void }) {
  const [pwd, setPwd] = useState("")
  const [see, setSee] = useState(false)
  const [err, setErr] = useState("")
  const [busy, setBusy] = useState(false)
  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!pwd) { setErr("กรอกรหัสผ่านก่อน"); return }
    setBusy(true); setErr("")
    try {
      const r = await fetch("/api/admin/login", {
        method: "POST", credentials: "same-origin",
        headers: { "Content-Type": "application/json" }, body: JSON.stringify({ password: pwd }),
      })
      const j = await r.json().catch(() => ({}))
      if (r.ok) { toast.success("เข้าสู่ระบบสำเร็จ"); onOk() }
      else setErr((j as { error?: string }).error || "เข้าสู่ระบบไม่สำเร็จ")
    } catch { setErr("เชื่อมต่อเซิร์ฟเวอร์ไม่ได้") }
    setBusy(false)
  }
  return (
    <div className="dark min-h-screen flex flex-col bg-slate-950 text-slate-100 relative">
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(124,58,237,0.15),transparent_60%)]" />
      <main className="flex-1 flex items-center justify-center p-6 relative">
        <Card className="w-full max-w-sm bg-slate-900/80 border-slate-800 shadow-2xl shadow-violet-950/40 backdrop-blur">
          <CardHeader className="text-center pb-3 pt-8">
            <div className="mx-auto h-16 w-16 rounded-2xl bg-gradient-to-br from-violet-600 to-fuchsia-500 grid place-items-center shadow-lg shadow-violet-900/50 mb-3">
              <ShieldCheck className="h-8 w-8 text-white" aria-hidden />
            </div>
            <CardTitle className="text-xl">แดชบอร์ดแอดมิน</CardTitle>
            <p className="text-xs text-slate-400 mt-1">เป่ายิ้งฉุบ — เข้าได้เฉพาะผู้ดูแลระบบ</p>
          </CardHeader>
          <CardContent className="pb-8">
            <form onSubmit={submit} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="admpwd" className="text-slate-300">รหัสผ่านแอดมิน</Label>
                <div className="relative">
                  <Input id="admpwd" type={see ? "text" : "password"} value={pwd} onChange={e => setPwd(e.target.value)}
                    placeholder="••••••••" autoFocus autoComplete="current-password"
                    className="bg-slate-950 border-slate-700 text-slate-100 pr-10" />
                  <button type="button" onClick={() => setSee(s => !s)}
                    aria-label={see ? "ซ่อนรหัสผ่าน" : "แสดงรหัสผ่าน"}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-500 hover:text-slate-300 transition-colors">
                    {see ? <EyeOff className="h-4 w-4" aria-hidden /> : <Eye className="h-4 w-4" aria-hidden />}
                  </button>
                </div>
              </div>
              {err && <p className="text-xs text-rose-300 bg-rose-950/50 border border-rose-900/70 rounded-md px-3 py-2">{err}</p>}
              <Button type="submit" disabled={busy} className={"w-full h-10 " + BTN_GRAD}>
                {busy ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <ShieldCheck className="h-4 w-4 mr-1" />}
                เข้าสู่ระบบ
              </Button>
            </form>
          </CardContent>
        </Card>
      </main>
      <Toaster theme="dark" position="top-center" richColors />
      <footer className="relative py-3 text-center text-[11px] text-slate-500">แดชบอร์ดแอดมิน · เป่ายิ้งฉุบ</footer>
    </div>
  )
}

function PasswordDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const [cur, setCur] = useState(""); const [next, setNext] = useState(""); const [busy, setBusy] = useState(false)
  async function submit() {
    setBusy(true)
    try {
      await api("/api/admin/password", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ current: cur, next }),
      })
      toast.success("เปลี่ยนรหัสผ่านแล้ว — ใช้รหัสใหม่ครั้งถัดไป")
      onOpenChange(false); setCur(""); setNext("")
    } catch (e) { toast.error((e as Error).message) }
    setBusy(false)
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-slate-900 border-slate-800 text-slate-100 max-w-sm rounded-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><KeyRound className="h-4 w-4 text-violet-300" /> เปลี่ยนรหัสผ่านแอดมิน</DialogTitle>
          <DialogDescription className="text-slate-400">รหัสใหม่ต้องยาวอย่างน้อย 8 ตัวอักษร — session อื่นที่ล็อกอินค้างจะถูกบังคับออก</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label className="text-slate-300">รหัสปัจจุบัน</Label>
            <Input type="password" value={cur} onChange={e => setCur(e.target.value)} className="bg-slate-950 border-slate-700" />
          </div>
          <div className="space-y-1.5">
            <Label className="text-slate-300">รหัสใหม่</Label>
            <Input type="password" value={next} onChange={e => setNext(e.target.value)} className="bg-slate-950 border-slate-700" />
          </div>
          <Button disabled={busy || !cur || next.length < 8} onClick={submit} className={"w-full " + BTN_GRAD}>
            {busy ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <KeyRound className="h-4 w-4 mr-1" />} ยืนยันเปลี่ยนรหัส
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}

function DeployDialog({ open, onOpenChange, busy, version, onConfirm }: {
  open: boolean; onOpenChange: (o: boolean) => void; busy: boolean; version: string; onConfirm: (notes: string) => void
}) {
  const [notes, setNotes] = useState("")
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-slate-900 border-slate-800 text-slate-100 max-w-sm rounded-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Rocket className="h-4 w-4 text-violet-300" /> Deploy เต็มรูปแบบ v{version || "?"}</DialogTitle>
          <DialogDescription className="text-slate-400">
            รันไปป์ไลน์ทั้ง 6 ขั้น: คัดลอกไฟล์ขึ้นเซิร์ฟเวอร์ + เขียน manifest + ประกาศ pointer + ตรวจปลายทาง — แอปที่ติดตั้งไว้จะอัปเดตเองทันที
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label className="text-slate-300">โน้ตเวอร์ชัน (เว้นว่าง = ใช้โน้ตเดิม)</Label>
            <Input value={notes} onChange={e => setNotes(e.target.value)} placeholder="สิ่งที่อัปเดตในเวอร์ชันนี้" className="bg-slate-950 border-slate-700" />
          </div>
          <Button disabled={busy} onClick={() => onConfirm(notes)} className="w-full bg-rose-600 hover:bg-rose-500 text-white">
            {busy ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Rocket className="h-4 w-4 mr-1" />} ยืนยัน deploy ตอนนี้
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}

/* ═══ v9.19 — ไดอะล็อกให้เหรียญ ═══ */
function GrantDialog({ open, onOpenChange, target, onDone }: {
  open: boolean; onOpenChange: (o: boolean) => void
  target: { cid?: string; bulk?: "online" } | null
  onDone: () => void
}) {
  const [amount, setAmount] = useState("100")
  const [note, setNote] = useState("")
  const [busy, setBusy] = useState(false)
  const n = parseInt(amount, 10)
  const valid = Number.isFinite(n) && n >= 1 && n <= 100000
  async function submit() {
    if (!valid || !target) return
    setBusy(true)
    try {
      const j = await api<{ created: number; amount: number }>("/api/admin/grant", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          target: target.cid ? { cid: target.cid } : target.bulk,
          amount: n,
          note: note.trim() || undefined,
        }),
      })
      toast.success(`ส่ง 🪙${j.amount} ให้ ${j.created} คนแล้ว`, { description: "ผู้เล่นจะได้รับใน heartbeat ถัดไป (≤45 วิ)" })
      onOpenChange(false); setNote(""); onDone()
    } catch (e) { toast.error((e as Error).message) }
    setBusy(false)
  }
  const label = target?.cid ? "ให้เหรียญผู้เล่น " + target.cid.slice(0, 10) + "…" : "ให้เหรียญผู้เล่นออนไลน์ทุกคน"
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-slate-900 border-slate-800 text-slate-100 max-w-sm rounded-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Coins className="h-4 w-4 text-amber-300" /> {label}</DialogTitle>
          <DialogDescription className="text-slate-400">เหรียญจะเข้าเกมผู้เล่นใน ≤45 วิ พร้อมข้อความแจ้งเตือนในเกม (ผู้เล่นต้องเปิดเกม v9.19.0+)</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="flex flex-wrap gap-1.5">
            {[50, 100, 300, 500, 1000, 5000].map(v => (
              <Button key={v} size="sm" variant={amount === String(v) ? "default" : "outline"}
                onClick={() => setAmount(String(v))}
                className={amount === String(v) ? "bg-amber-600 hover:bg-amber-500 text-white border-0" : "border-slate-700 text-slate-200"}>🪙 {v}</Button>
            ))}
          </div>
          <div className="space-y-1.5">
            <Label className="text-slate-300">จำนวนเหรียญ (1–100,000)</Label>
            <Input type="number" min={1} max={100000} value={amount} onChange={e => setAmount(e.target.value)} className="bg-slate-950 border-slate-700" />
          </div>
          <div className="space-y-1.5">
            <Label className="text-slate-300">โน้ตถึงผู้เล่น (ถ้ามี)</Label>
            <Input value={note} onChange={e => setNote(e.target.value)} maxLength={120} placeholder="เช่น รางวัลกิจกรรมสุดสัปดาห์" className="bg-slate-950 border-slate-700" />
          </div>
          <Button disabled={busy || !valid} onClick={submit} className="w-full bg-amber-600 hover:bg-amber-500 text-white">
            {busy ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Coins className="h-4 w-4 mr-1" />} ยืนยันส่งเหรียญ
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}

/* ═══ v9.29 — กล่องปฏิเสธคำสั่งซื้อพร้อมเหตุผลด่วน ═══
   เหตุผลจะถูกส่งถึงผู้เล่นในเกมทันที (toast + หน้าเติมเหรียญ) — เดิมปฏิเสธเงียบ ๆ ผู้เล่นไม่รู้สาเหตุ */
const REJ_REASONS = [
  "สลิปไม่ถูกต้องหรือภาพไม่ชัด",
  "จำนวนเงินไม่ตรงกับแพ็กเกจ",
  "สลิปซ้ำหรือถูกใช้ไปแล้ว",
  "โอนเข้าบัญชีผิด",
]
function RejectDialog({ open, onOpenChange, busy, onConfirm }: {
  open: boolean; onOpenChange: (o: boolean) => void; busy: boolean; onConfirm: (note?: string) => void
}) {
  const [sel, setSel] = useState<string | null>(null)
  const [custom, setCustom] = useState("")
  const note = custom.trim() || sel || undefined
  return (
    <Dialog open={open} onOpenChange={o => { onOpenChange(o); if (!o) { setSel(null); setCustom("") } }}>
      <DialogContent className="bg-slate-900 border-slate-800 text-slate-100 max-w-sm rounded-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><ReceiptText className="h-4 w-4 text-rose-300" /> ปฏิเสธคำสั่งซื้อ</DialogTitle>
          <DialogDescription className="text-slate-400">เลือกเหตุผล — ผู้เล่นจะเห็นในเกมทันที (toast + หน้าเติมเหรียญ) ทำให้รู้สาเหตุและแก้ไขสลิปใหม่ได้</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="flex flex-col gap-1.5">
            {REJ_REASONS.map(r => (
              <button key={r} onClick={() => { setSel(r); setCustom("") }}
                className={"rounded-lg border px-3 py-2 text-left text-xs font-medium transition " + (sel === r && !custom.trim() ? "border-rose-500 bg-rose-950/50 text-rose-200" : "border-slate-700 bg-slate-950/60 text-slate-300 hover:border-slate-500")}>
                {r}
              </button>
            ))}
          </div>
          <div className="space-y-1.5">
            <Label className="text-slate-300">หรือพิมพ์เหตุผลเอง</Label>
            <Input value={custom} onChange={e => setCustom(e.target.value)} maxLength={160} placeholder="เช่น โอน ฿49 แต่เลือกแพ็ก ฿199" className="bg-slate-950 border-slate-700" />
          </div>
          <Button disabled={busy || !note} onClick={() => { onConfirm(note); setSel(null); setCustom("") }} className="w-full border-0 bg-rose-600 text-white hover:bg-rose-500">
            {busy ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <ReceiptText className="h-4 w-4 mr-1" />} ยืนยันปฏิเสธ
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}

/* ═══ v9.19 — ตัวแก้ร้านค้า (Remote Shop) ═══ */
const DEFAULT_SHOP: ShopItem[] = [
  ...["🐯", "🦈", "🐢", "🐙", "🎃", "🦇", "🦅", "👻", "💀", "🐲", "⭐", "🧙", "🦸", "🔥", "👑", "💎"].map((e, i) => ({
    sec: "av" as const, e, p: [40, 40, 30, 30, 35, 45, 50, 50, 55, 60, 75, 80, 85, 100, 90, 120][i],
    nm: { en: "Avatar", th: "อวตาร" },
  })),
  { sec: "ti", id: "rock", p: 25, nm: { en: "Stone Hand", th: "มือหิน" } },
  { sec: "ti", id: "scis", p: 45, nm: { en: "Scissors Pro", th: "เซียนกรรไกร" } },
  { sec: "ti", id: "rnd", p: 45, nm: { en: "Random God", th: "เทพสุ่ม" } },
  { sec: "ti", id: "ghost", p: 60, nm: { en: "Shadow Master", th: "จอมเงา" } },
  { sec: "ti", id: "champ", p: 90, nm: { en: "Arena Royalty", th: "ราชันประลอง" } },
  { sec: "ti", id: "legend", p: 150, nm: { en: "Living Legend", th: "ตำนานเป่ายิ้งฉุบ" } },
  { sec: "bo", id: "xp2x", e: "⚡", p: 80, nm: { en: "XP ×2 — 1 hour", th: "XP สองเท่า (1 ชม.)" } },
  { sec: "bo", id: "shield", e: "🛡️", p: 40, nm: { en: "Streak Shield", th: "เกราะป้องกันสตรีค" } },
  { sec: "bo", id: "life", e: "❤️", p: 60, nm: { en: "Extra Life (Survival)", th: "ชีวิตพิเศษ (เอาชีวิตรอด)" } },
]
const SEC_TH: Record<string, string> = { av: "อวตาร", ti: "ฉายา", bo: "บูสเตอร์" }
const SEC_TONE: Record<string, string> = {
  av: "border-fuchsia-700/60 text-fuchsia-300 bg-fuchsia-500/5",
  ti: "border-violet-700/60 text-violet-300 bg-violet-500/5",
  bo: "border-amber-700/60 text-amber-300 bg-amber-500/5",
}

function ShopEditor({ override, onSaved }: { override: ShopItem[] | null; onSaved: () => void }) {
  const [items, setItems] = useState<ShopItem[]>(() => override ?? DEFAULT_SHOP.map(x => ({ ...x, nm: { ...x.nm } })))
  const [sec, setSec] = useState<"av" | "ti" | "bo">("av")
  const [key, setKey] = useState("")
  const [en, setEn] = useState("")
  const [th, setTh] = useState("")
  const [price, setPrice] = useState("50")
  const [busy, setBusy] = useState(false)

  function addItem() {
    const p = parseInt(price, 10)
    if (!Number.isFinite(p) || p < 0 || p > 1000000) { toast.error("ราคาต้องเป็น 0–1,000,000"); return }
    const k = key.trim()
    if (sec === "av" && !k) { toast.error("ใส่อิโมจิอวตารก่อน"); return }
    if (sec !== "av" && !/^[a-z0-9-]{1,16}$/i.test(k)) { toast.error("ไอดีต้องเป็น a-z 0-9 ยาว 1-16 ตัว"); return }
    if (sec === "bo" && !["xp2x", "shield", "life"].includes(k)) { toast.error("บูสเตอร์มีเฉพาะ id: xp2x / shield / life"); return }
    if (items.some(it => it.sec === sec && (sec === "av" ? it.e : it.id) === k)) { toast.error("มีสินค้านี้ในลิสต์แล้ว"); return }
    const nmEn = en.trim().slice(0, 40) || k
    const nmTh = th.trim().slice(0, 40) || nmEn
    setItems([...items, sec === "av"
      ? { sec, e: k.slice(0, 4), p, nm: { en: nmEn, th: nmTh } }
      : { sec, id: k.toLowerCase(), p, nm: { en: nmEn, th: nmTh } }])
    setKey(""); setEn(""); setTh("")
  }

  function patchItem(i: number, patch: Partial<ShopItem>) {
    setItems(items.map((it, j) => (j === i ? { ...it, ...patch } : it)))
  }

  async function save() {
    setBusy(true)
    try {
      await api("/api/admin/shop", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ items }),
      })
      toast.success(`บันทึกร้านค้า ${items.length} รายการ`, { description: "เกมทุกเครื่องจะได้ร้านค้าใหม่ใน ≤45 วิ" })
      onSaved()
    } catch (e) { toast.error((e as Error).message) }
    setBusy(false)
  }
  async function reset() {
    setBusy(true)
    try {
      await api("/api/admin/shop", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ reset: true }),
      })
      toast.success("ร้านค้ากลับไปใช้ค่าเริ่มต้นของเกมแล้ว")
      onSaved()
    } catch (e) { toast.error((e as Error).message) }
    setBusy(false)
  }

  return (
    <div className="space-y-4">
      <Card className="bg-slate-900/70 border-slate-800/80">
        <CardContent className="p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div className="text-xs space-y-1">
            {override
              ? <p className="flex flex-wrap items-center gap-1.5"><Badge className="bg-violet-600/20 text-violet-300 border border-violet-700/50">แดชบอร์ดควบคุมร้านค้า</Badge> <span className="text-slate-400">ทับร้านค้าเริ่มต้นของเกม ({override.length} รายการ)</span></p>
              : <p className="flex flex-wrap items-center gap-1.5"><Badge variant="outline" className="border-slate-700 text-slate-300">เกมใช้ร้านค้าเริ่มต้น</Badge> <span className="text-slate-400">กด บันทึก เพื่อเริ่มควบคุมจากแดชบอร์ด (โหลดรายการเริ่มต้นให้แก้แล้ว)</span></p>}
            <p className="text-slate-500">เกมทุกเครื่อง (v9.19.0+) จะได้ร้านค้าใหม่ใน heartbeat ถัดไป ≤45 วิ · ลบสินค้า = ผู้เล่นที่ซื้อไว้แล้วยังใช้ได้ตามปกติ</p>
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            <Button size="sm" variant="outline" disabled={busy} onClick={() => setItems(DEFAULT_SHOP.map(x => ({ ...x, nm: { ...x.nm } })))}
              className="border-slate-700 text-slate-200 hover:bg-slate-800"><Store className="h-4 w-4 mr-1" /> โหลดค่าเริ่มต้น</Button>
            <Button size="sm" variant="outline" disabled={busy || !override} onClick={reset}
              className="border-rose-700/60 text-rose-300 hover:bg-rose-950/50"><Trash2 className="h-4 w-4 mr-1" /> กลับไปใช้ของเกม</Button>
            <Button size="sm" disabled={busy} onClick={save} className={BTN_GRAD}>
              {busy ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Send className="h-4 w-4 mr-1" />} บันทึกส่งเกมทุกเครื่อง ({items.length})
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card className="bg-slate-900/70 border-slate-800/80">
        <CardHeader className="pb-2 border-b border-slate-800/60">
          <CardTitle className="text-sm flex items-center gap-2.5">
            <span className={"h-7 w-7 rounded-lg grid place-items-center ring-1 ring-inset shrink-0 " + TONE.fuchsia}>
              <Store className="h-3.5 w-3.5" aria-hidden />
            </span>
            สินค้าในร้าน <span className="text-slate-500 font-normal">({items.length}/60)</span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className={SCROLL_CLS + " max-h-[420px]"}>
            <Table>
              <TableHeader><TableRow className="border-slate-800/80 bg-slate-950/60 hover:bg-slate-950/60"><TableHead>ส่วน</TableHead><TableHead>สินค้า</TableHead><TableHead>ชื่อ EN</TableHead><TableHead>ชื่อ TH</TableHead><TableHead>ราคา 🪙</TableHead><TableHead></TableHead></TableRow></TableHeader>
              <TableBody>
                {items.length === 0 && <TableRow className="border-slate-800/80"><TableCell colSpan={6}><EmptyState icon={Store} title="ร้านว่าง" desc="จะไม่มีสินค้าแสดงในเกม — เพิ่มสินค้าด้านล่างได้เลย" /></TableCell></TableRow>}
                {items.map((it, i) => (
                  <TableRow key={it.sec + (it.id || it.e) + i} className="border-slate-800/80 hover:bg-slate-800/30">
                    <TableCell><Badge variant="outline" className={SEC_TONE[it.sec]}>{SEC_TH[it.sec]}</Badge></TableCell>
                    <TableCell className="text-sm text-slate-100">{it.sec === "av" ? it.e : it.id}</TableCell>
                    <TableCell><Input value={it.nm.en} onChange={e => patchItem(i, { nm: { ...it.nm, en: e.target.value.slice(0, 40) } })} className="bg-slate-950 border-slate-700 text-slate-100 h-8 text-xs w-36" /></TableCell>
                    <TableCell><Input value={it.nm.th} onChange={e => patchItem(i, { nm: { ...it.nm, th: e.target.value.slice(0, 40) } })} className="bg-slate-950 border-slate-700 text-slate-100 h-8 text-xs w-36" /></TableCell>
                    <TableCell><Input type="number" min={0} max={1000000} value={String(it.p)} onChange={e => patchItem(i, { p: Math.max(0, parseInt(e.target.value || "0", 10) || 0) })} className="bg-slate-950 border-slate-700 text-slate-100 h-8 text-xs w-20" /></TableCell>
                    <TableCell><Button size="sm" variant="ghost" aria-label="ลบสินค้า" onClick={() => setItems(items.filter((_, j) => j !== i))} className="text-rose-300 hover:text-rose-200 hover:bg-rose-950/40 h-8 px-2"><Trash2 className="h-4 w-4" /></Button></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <Card className="bg-slate-900/70 border-slate-800/80">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm flex items-center gap-2.5">
            <span className={"h-7 w-7 rounded-lg grid place-items-center ring-1 ring-inset shrink-0 " + TONE.emerald}>
              <Plus className="h-3.5 w-3.5" aria-hidden />
            </span>
            เพิ่มสินค้าใหม่
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap gap-2">
            {(["av", "ti", "bo"] as const).map(s => (
              <Button key={s} size="sm" variant={sec === s ? "default" : "outline"} onClick={() => setSec(s)}
                className={sec === s ? BTN_GRAD + " border-0" : "border-slate-700 text-slate-200 hover:bg-slate-800"}>{SEC_TH[s]}</Button>
            ))}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            <div className="space-y-1">
              <Label className="text-slate-400 text-[11px]">{sec === "av" ? "อิโมจิ" : "ไอดี"}</Label>
              <Input value={key} onChange={e => setKey(e.target.value)} placeholder={sec === "av" ? "🐉" : "gold-cup"} className="bg-slate-950 border-slate-700" />
            </div>
            <div className="space-y-1"><Label className="text-slate-400 text-[11px]">ชื่อ EN</Label>
              <Input value={en} onChange={e => setEn(e.target.value)} placeholder="Golden Cup" className="bg-slate-950 border-slate-700" /></div>
            <div className="space-y-1"><Label className="text-slate-400 text-[11px]">ชื่อ TH</Label>
              <Input value={th} onChange={e => setTh(e.target.value)} placeholder="ถ้วยทองคำ" className="bg-slate-950 border-slate-700" /></div>
            <div className="space-y-1"><Label className="text-slate-400 text-[11px]">ราคา 🪙</Label>
              <Input type="number" min={0} value={price} onChange={e => setPrice(e.target.value)} className="bg-slate-950 border-slate-700" /></div>
            <div className="space-y-1"><Label className="text-slate-400 text-[11px] invisible">-</Label>
              <Button size="sm" onClick={addItem} className="w-full bg-emerald-600 hover:bg-emerald-500 text-white"><Plus className="h-4 w-4 mr-1" /> เพิ่ม</Button></div>
          </div>
          {sec === "bo" && <p className="text-[11px] text-slate-500">บูสเตอร์ใช้ได้เฉพาะ id มาตรฐานของเกม: xp2x (XP ×2) · shield (เกราะสตรีค) · life (ชีวิตพิเศษ) — แก้ราคา/ชื่อ/ลบได้อิสระ</p>}
        </CardContent>
      </Card>
    </div>
  )
}

/* ═══ v9.20 — ตัวแก้กงล้อนำโชค (Remote Wheel) ═══ */
const DEFAULT_WHEEL: WheelSeg[] = [
  { c: "#22c55e", lb: "🪙5", coins: 5, xp: 0, w: 1 },
  { c: "#3b82f6", lb: "🪙10", coins: 10, xp: 0, w: 1 },
  { c: "#f59e0b", lb: "⚡30", coins: 0, xp: 30, w: 1 },
  { c: "#8b5cf6", lb: "🪙15", coins: 15, xp: 0, w: 1 },
  { c: "#ec4899", lb: "🪙25", coins: 25, xp: 0, w: 1 },
  { c: "#14b8a6", lb: "🪙40", coins: 40, xp: 0, w: 1 },
  { c: "#f97316", lb: "💰100", coins: 100, xp: 0, w: 1 },
  { c: "#6366f1", lb: "🪙20", coins: 20, xp: 0, w: 1 },
]

function WheelPreview({ segs }: { segs: WheelSeg[] }) {
  const n = Math.max(1, segs.length)
  const A = 360 / n
  return (
    <div className="relative mx-auto" style={{ width: 184, height: 184 }} aria-hidden>
      <div className="absolute left-1/2 -translate-x-1/2 -top-1 text-lg drop-shadow">▼</div>
      <div
        className="relative rounded-full border-4 border-violet-500 shadow-lg"
        style={{
          width: 168, height: 168, margin: "12px auto 0",
          background: "conic-gradient(from -" + A / 2 + "deg," +
            segs.map((s, i) => s.c + " " + (i * A) + "deg " + (i * A + A) + "deg").join(",") + ")",
        }}
      >
        {segs.map((s, i) => {
          /* v9.22 — ป้ายกลางช่อง (แก้ v9.21 คลาดครึ่งช่อง) + ช่องเยอะ (≥10) ขยับป้าย/ลดฟอนต์ กันทับกัน */
          const a = ((i * A - 90) * Math.PI) / 180
          const rp = segs.length >= 10 ? 64 : 56
          const lw = segs.length >= 10 ? 34 : 40
          return (
            <div key={i} className="absolute font-extrabold text-white text-center"
              style={{
                fontSize: segs.length >= 10 ? 9 : 10, width: lw, lineHeight: "14px",
                whiteSpace: "nowrap",
                left: `calc(50% + ${rp * Math.cos(a) - lw / 2}px)`,
                top: `calc(50% + ${rp * Math.sin(a) - 7}px)`,
                textShadow: "0 1px 3px rgba(0,0,0,.55)",
              }}>
              {s.lb || (s.coins > 0 ? "🪙" + s.coins : "⚡" + s.xp)}
            </div>
          )
        })}
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 h-11 w-11 rounded-full bg-slate-900 border-[3px] border-violet-500 grid place-items-center text-xl z-10">🎡</div>
      </div>
    </div>
  )
}

/* v9.24 — กล่องพิมพ์เปอร์เซ็นต์: พิมพ์อิสระ กด Enter/blur ค่อย commit (กัน rebalance ระหว่างพิมพ์) */
function PercentInput({ value, onCommit, ariaLabel }: { value: number; onCommit: (v: number) => void; ariaLabel: string }) {
  const [txt, setTxt] = useState<string | null>(null)
  return (
    <Input
      type="number" inputMode="decimal" step={0.01} min={0.01} max={100}
      aria-label={ariaLabel}
      className="bg-slate-950 border-slate-700 text-slate-100 h-8 text-xs w-[74px]"
      value={txt ?? value.toFixed(2)}
      onChange={e => setTxt(e.target.value)}
      onBlur={() => { if (txt !== null) { const p = parseFloat(txt.replace(",", ".")); if (Number.isFinite(p)) onCommit(Math.max(0.01, Math.min(100, p))); } setTxt(null) }}
      onKeyDown={e => { if (e.key === "Enter") (e.target as HTMLInputElement).blur() }}
    />
  )
}

function WheelEditor({ override, onSaved }: { override: WheelOv | null; onSaved: () => void }) {
  const [segs, setSegs] = useState<WheelSeg[]>(() =>
    override && Array.isArray(override.segs) ? override.segs.map(s => ({ ...s })) : DEFAULT_WHEEL.map(s => ({ ...s })))
  const [cost, setCost] = useState<string>(() => String(override ? override.cost : 25))
  const [busy, setBusy] = useState(false)
  /* v9.21 — ทดลองหมุน (จำลองบนแดชบอร์ด — ไม่กระทบผู้เล่น/เซิร์ฟเวอร์) */
  const [simRot, setSimRot] = useState(0)
  const [simBusy, setSimBusy] = useState(false)
  const [simLog, setSimLog] = useState<string[]>([])

  function patchSeg(i: number, patch: Partial<WheelSeg>) {
    setSegs(segs.map((s, j) => (j === i ? { ...s, ...patch } : s)))
  }
  /* v9.24 — ตั้งเปอร์เซ็นต์โอกาสตรง ๆ: พิมพ์ 40 = ช่องนี้ได้ 40% พอดี ช่องที่เหลือแบ่งกันตามสัดส่วนเดิม
     เก็บเป็นน้ำหนัก w = %×100 (ละเอียด 0.01%) — เกมสุ่มตามสัดส่วน w เดิม */
  function setPct(i: number, pct: number) {
    const W = 10000
    const me = Math.max(1, Math.min(W, Math.round(pct * 100)))
    const rest = Math.max(0, W - me)
    const oSum = segs.reduce((a, s, j) => (j === i ? a : a + (Number(s.w) || 1)), 0)
    setSegs(segs.map((s, j) => {
      if (j === i) return { ...s, w: me }
      const base = Number(s.w) || 1
      const wv = oSum > 0 ? Math.max(1, Math.round(rest * (base / oSum))) : Math.max(1, Math.round(rest / Math.max(1, segs.length - 1)))
      return { ...s, w: Math.min(W, wv) }
    }))
  }
  function addSeg() {
    if (segs.length >= 12) { toast.error("ช่องเยอะเกิน (สูงสุด 12 ช่อง)"); return }
    const palette = ["#ef4444", "#f97316", "#eab308", "#22c55e", "#14b8a6", "#3b82f6", "#8b5cf6", "#ec4899"]
    setSegs([...segs, { c: palette[segs.length % palette.length], lb: "🪙50", coins: 50, xp: 0, w: 1 }])
  }
  /* v9.21 — สลับลำดับช่อง (ขึ้น/ลง) */
  function moveSeg(i: number, dir: -1 | 1) {
    const j = i + dir
    if (j < 0 || j >= segs.length) return
    const nx = [...segs]; const t = nx[i]; nx[i] = nx[j]; nx[j] = t
    setSegs(nx)
  }
  /* v9.21 — ทำซ้ำช่อง (สีถัดไปในพาเลตต์) */
  function dupSeg(i: number) {
    if (segs.length >= 12) { toast.error("ช่องเยอะเกิน (สูงสุด 12 ช่อง)"); return }
    const s = segs[i]
    const palette = ["#ef4444", "#f97316", "#eab308", "#22c55e", "#14b8a6", "#3b82f6", "#8b5cf6", "#ec4899"]
    const c = palette[(palette.indexOf(s.c) + 1 + palette.length) % palette.length] || palette[i % palette.length]
    setSegs([...segs.slice(0, i + 1), { ...s, c }, ...segs.slice(i + 1)])
  }
  /* v9.21 — จำลองการหมุนตามน้ำหนัก (สูตรเดียวกับในเกม) */
  function testSpin() {
    if (simBusy || segs.length === 0) return
    const tw = segs.reduce((a, s) => a + (Number(s.w) || 0), 0)
    if (tw <= 0) return
    let p = Math.random() * tw, target = 0
    for (let i = 0; i < segs.length; i++) { p -= (Number(segs[i].w) || 0); if (p <= 0) { target = i; break } }
    const A = 360 / segs.length
    const jit = Math.random() * Math.min(24, A / 2) - Math.min(12, A / 4)
    const want = ((360 - (target * A + jit)) % 360 + 360) % 360
    const cur = ((simRot % 360) + 360) % 360
    setSimRot(simRot + 720 + ((want - cur + 360) % 360))
    setSimBusy(true)
    const seg = segs[target]
    const label = seg.lb || (seg.coins > 0 ? "🪙" + seg.coins : "⚡" + seg.xp)
    setTimeout(() => {
      setSimLog(l => [label, ...l].slice(0, 8))
      setSimBusy(false)
    }, 1900)
  }
  const cN = parseInt(cost, 10)
  const costValid = Number.isFinite(cN) && cN >= 0 && cN <= 100000
  const wTotal = segs.reduce((a, s) => a + (Number(s.w) || 0), 0)
  /* v9.21 — มูลค่ารางวัลเฉลี่ยต่อการหมุน (EV) — ช่วยทุบงบประมาณเศรษฐกิจเกม */
  const evCoins = wTotal > 0 ? segs.reduce((a, s) => a + s.coins * (Number(s.w) || 0), 0) / wTotal : 0
  const evXp = wTotal > 0 ? segs.reduce((a, s) => a + s.xp * (Number(s.w) || 0), 0) / wTotal : 0

  async function save() {
    if (segs.length < 4) { toast.error("ต้องมีอย่างน้อย 4 ช่อง"); return }
    if (segs.some(s => s.coins <= 0 && s.xp <= 0)) { toast.error("ทุกช่องต้องมีรางวัล เหรียญหรือ XP อย่างน้อย 1"); return }
    if (!costValid) { toast.error("ราคาหมุนต้องเป็น 0–100,000"); return }
    setBusy(true)
    try {
      await api("/api/admin/wheel", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ segs, cost: cN }),
      })
      toast.success(`บันทึกกงล้อ ${segs.length} ช่องแล้ว`, { description: "เกมทุกเครื่องจะได้วงล้อใหม่ใน ≤45 วิ" })
      onSaved()
    } catch (e) { toast.error((e as Error).message) }
    setBusy(false)
  }
  async function reset() {
    setBusy(true)
    try {
      await api("/api/admin/wheel", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ reset: true }),
      })
      toast.success("กงล้อกลับไปใช้ค่าเริ่มต้นของเกมแล้ว")
      onSaved()
    } catch (e) { toast.error((e as Error).message) }
    setBusy(false)
  }

  return (
    <div className="space-y-4">
      <Card className="bg-slate-900/70 border-slate-800/80">
        <CardContent className="p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div className="text-xs space-y-1">
            {override
              ? <p className="flex flex-wrap items-center gap-1.5"><Badge className="bg-amber-600/20 text-amber-300 border border-amber-700/50">แดชบอร์ดควบคุมกงล้อ</Badge> <span className="text-slate-400">ทับวงล้อเริ่มต้นของเกม ({override.segs.length} ช่อง · หมุน {override.cost === 0 ? "ฟรี" : "🪙" + override.cost})</span></p>
              : <p className="flex flex-wrap items-center gap-1.5"><Badge variant="outline" className="border-slate-700 text-slate-300">เกมใช้วงล้อเริ่มต้น</Badge> <span className="text-slate-400">กด บันทึก เพื่อเริ่มควบคุมจากแดชบอร์ด (โหลดช่องเริ่มต้นให้แก้แล้ว)</span></p>}
            <p className="text-slate-500">เกมทุกเครื่อง (v9.20.0+) จะได้วงล้อใหม่ใน heartbeat ถัดไป ≤45 วิ · พิมพ์เลขในคอลัมน์ "โอกาส %" เพื่อตั้งตรง (ช่องอื่นปรับตามอัตโนมัติ) · หรือแก้น้ำหนัก w (1-10000) ตรง ๆ</p>
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            <Button size="sm" variant="outline" disabled={busy} onClick={() => { setSegs(DEFAULT_WHEEL.map(s => ({ ...s }))); setCost("25") }}
              className="border-slate-700 text-slate-200 hover:bg-slate-800"><FerrisWheel className="h-4 w-4 mr-1" /> โหลดค่าเริ่มต้น</Button>
            <Button size="sm" variant="outline" disabled={busy || !override} onClick={reset}
              className="border-rose-700/60 text-rose-300 hover:bg-rose-950/50"><Trash2 className="h-4 w-4 mr-1" /> กลับไปใช้ของเกม</Button>
            <Button size="sm" disabled={busy} onClick={save} className={BTN_GRAD}>
              {busy ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Send className="h-4 w-4 mr-1" />} บันทึกส่งเกมทุกเครื่อง ({segs.length} ช่อง)
            </Button>
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-[260px_1fr] gap-4 items-start">
        <Card className="bg-slate-900/70 border-slate-800/80">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2.5">
              <span className={"h-7 w-7 rounded-lg grid place-items-center ring-1 ring-inset shrink-0 " + TONE.amber}>
                <FerrisWheel className="h-3.5 w-3.5" aria-hidden />
              </span>
              พรีวิววงล้อ
            </CardTitle>
          </CardHeader>
          <CardContent>
            {/* v9.21 — พรีวิวหมุนได้: ทดลองหมุนตามน้ำหนัก ดูผลก่อนบันทึกจริง */}
            <div style={{ transform: "rotate(" + simRot + "deg)", transition: "transform 1.8s cubic-bezier(.15,.85,.25,1)" }}>
              <WheelPreview segs={segs} />
            </div>
            <div className="flex justify-center mt-2">
              <Button size="sm" variant="outline" disabled={simBusy || segs.length === 0} onClick={testSpin}
                className="border-slate-700 text-slate-200 hover:bg-slate-800">
                {simBusy ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <FerrisWheel className="h-4 w-4 mr-1" />}
                ทดลองหมุน (จำลอง)
              </Button>
            </div>
            {simLog.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5 justify-center">
                {simLog.map((lb, i) => (
                  <span key={i} className={"text-[11px] font-bold rounded-full px-2.5 py-1 border " + (i === 0 ? "bg-emerald-600/20 text-emerald-300 border-emerald-700/50" : "bg-slate-800/60 text-slate-300 border-slate-700")}>{lb}</span>
                ))}
              </div>
            )}
            <div className="mt-3 space-y-1.5">
              <div className="flex items-center justify-between">
                <Label className="text-slate-400 text-[11px]">ราคาหมุน (สปินฟรีวันละครั้งนอกเหนือจากนี้)</Label>
              </div>
              <div className="flex gap-2">
                <Input type="number" min={0} max={100000} value={cost} onChange={e => setCost(e.target.value)}
                  className="bg-slate-950 border-slate-700 text-slate-100 h-9" aria-label="ราคาหมุนกงล้อ" />
                <Badge variant="outline" className="border-slate-700 text-slate-300 whitespace-nowrap self-center">
                  {costValid && cN === 0 ? "ฟรี" : "🪙 " + (Number.isFinite(cN) ? cN : "?")}
                </Badge>
              </div>
              <p className="text-[11px] text-slate-500">โอกาสรวม {segs.length} ช่อง (แสดงเป็น % ของการหมุนจริง รวม 100% เสมอ) · น้ำหนักรวม {wTotal}</p>
              {/* v9.21 — มูลค่าเฉลี่ย/หมุน เทียบราคาหมุน เห็นกำไร-ขาดทุนของเศรษฐกิจเกมทันที */}
              <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-2 text-[11px] space-y-0.5">
                <p className="text-slate-400">มูลค่ารางวัลเฉลี่ย/หมุน (ตามน้ำหนัก):</p>
                <p className="font-bold text-slate-200">
                  {evCoins > 0 && <span>🪙 {evCoins.toFixed(1)} </span>}
                  {evXp > 0 && <span>⚡ {evXp.toFixed(1)} XP</span>}
                  {evCoins <= 0 && evXp <= 0 && <span className="text-slate-500">-</span>}
                </p>
                {costValid && cN > 0 && evCoins > 0 && (
                  <p className={(evCoins - cN >= 0 ? "text-amber-300" : "text-emerald-300")}>
                    {evCoins - cN >= 0
                      ? <>⚠️ เกมเสียเปรียบ 🪙{Math.abs(evCoins - cN).toFixed(1)}/หมุน — ผู้เล่นได้เปรียบ</>
                      : <>เกมได้เปรียบ 🪙{(cN - evCoins).toFixed(1)}/หมุน</>}
                  </p>
                )}
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-slate-900/70 border-slate-800/80">
          <CardHeader className="pb-2 border-b border-slate-800/60">
            <CardTitle className="text-sm flex items-center gap-2.5">
              <span className={"h-7 w-7 rounded-lg grid place-items-center ring-1 ring-inset shrink-0 " + TONE.violet}>
                <Plus className="h-3.5 w-3.5" aria-hidden />
              </span>
              ช่องรางวัล <span className="text-slate-500 font-normal">({segs.length}/12)</span>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className={SCROLL_CLS + " overflow-x-auto max-h-[420px]"}>
              <Table>
                <TableHeader><TableRow className="border-slate-800/80 bg-slate-950/60 hover:bg-slate-950/60"><TableHead>สี</TableHead><TableHead>ป้ายบนวงล้อ</TableHead><TableHead>ชนิดรางวัล</TableHead><TableHead>จำนวน</TableHead><TableHead>น้ำหนัก w (1-10000)</TableHead><TableHead className="min-w-[150px]">โอกาส % (ตั้งได้)</TableHead><TableHead></TableHead></TableRow></TableHeader>
                <TableBody>
                  {segs.length === 0 && <TableRow className="border-slate-800/80"><TableCell colSpan={7}><EmptyState icon={FerrisWheel} title="ไม่มีช่องรางวัล" desc="เพิ่มช่องอย่างน้อย 4 ช่องก่อนบันทึก" /></TableCell></TableRow>}
                  {segs.map((s, i) => (
                    <TableRow key={i} className="border-slate-800/80 hover:bg-slate-800/30">
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <input type="color" value={/^#[0-9a-fA-F]{6}$/.test(s.c) ? s.c : "#22c55e"}
                            onChange={e => patchSeg(i, { c: e.target.value })}
                            className="h-8 w-9 rounded border border-slate-700 bg-slate-950 cursor-pointer" aria-label={"สีช่องที่ " + (i + 1)} />
                          <span className="text-[11px] font-mono text-slate-400">{s.c}</span>
                        </div>
                      </TableCell>
                      <TableCell><Input value={s.lb} onChange={e => patchSeg(i, { lb: e.target.value.slice(0, 14) })} placeholder="🪙5" className="bg-slate-950 border-slate-700 text-slate-100 h-8 text-xs w-24" /></TableCell>
                      <TableCell>
                        <div className="flex gap-1">
                          <Button size="sm" variant={s.coins > 0 ? "default" : "outline"} onClick={() => patchSeg(i, { coins: s.coins > 0 ? s.coins : 10, xp: 0 })}
                            className={s.coins > 0 ? "h-7 px-2 text-xs bg-amber-600 hover:bg-amber-500 text-white border-0" : "h-7 px-2 text-xs border-slate-700 text-slate-300"}>🪙 เหรียญ</Button>
                          <Button size="sm" variant={s.xp > 0 ? "default" : "outline"} onClick={() => patchSeg(i, { xp: s.xp > 0 ? s.xp : 30, coins: 0 })}
                            className={s.xp > 0 ? "h-7 px-2 text-xs bg-violet-600 hover:bg-violet-500 text-white border-0" : "h-7 px-2 text-xs border-slate-700 text-slate-300"}>⚡ XP</Button>
                        </div>
                      </TableCell>
                      <TableCell><Input type="number" min={1} value={String(s.coins > 0 ? s.coins : s.xp)}
                        onChange={e => { const v = Math.max(1, parseInt(e.target.value || "1", 10) || 1); patchSeg(i, s.coins > 0 ? { coins: v } : { xp: v }) }}
                        className="bg-slate-950 border-slate-700 text-slate-100 h-8 text-xs w-20" /></TableCell>
                      <TableCell><Input type="number" min={1} max={10000} value={String(s.w)}
                        onChange={e => patchSeg(i, { w: Math.max(1, Math.min(10000, parseInt(e.target.value || "1", 10) || 1)) })}
                        className="bg-slate-950 border-slate-700 text-slate-100 h-8 text-xs w-20" /></TableCell>
                      {/* v9.21 แถบโอกาส + v9.24 พิมพ์ % ตั้งตรงได้ (setPct: ช่องอื่น rebalance อัตโนมัติ) */}
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <div className="h-1.5 w-14 rounded-full bg-slate-800 overflow-hidden shrink-0">
                            <div className="h-full rounded-full transition-all" style={{ width: (wTotal > 0 ? Math.min(100, (Number(s.w) || 0) / wTotal * 100) : 0) + "%", background: s.c }} />
                          </div>
                          <PercentInput
                            value={wTotal > 0 ? ((Number(s.w) || 0) / wTotal * 100) : 0}
                            onCommit={v => setPct(i, v)}
                            ariaLabel={"เปอร์เซ็นต์โอกาสช่องที่ " + (i + 1)}
                          />
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-0.5">
                          <Button size="sm" variant="ghost" aria-label={"เลื่อนช่องที่ " + (i + 1) + " ขึ้น"} disabled={i === 0} onClick={() => moveSeg(i, -1)}
                            className="text-slate-400 hover:text-slate-100 hover:bg-slate-800 h-8 w-8 p-0 disabled:opacity-20"><ArrowUp className="h-3.5 w-3.5" /></Button>
                          <Button size="sm" variant="ghost" aria-label={"เลื่อนช่องที่ " + (i + 1) + " ลง"} disabled={i === segs.length - 1} onClick={() => moveSeg(i, 1)}
                            className="text-slate-400 hover:text-slate-100 hover:bg-slate-800 h-8 w-8 p-0 disabled:opacity-20"><ArrowDown className="h-3.5 w-3.5" /></Button>
                          <Button size="sm" variant="ghost" aria-label={"ทำซ้ำช่องที่ " + (i + 1)} disabled={segs.length >= 12} onClick={() => dupSeg(i)}
                            className="text-slate-400 hover:text-slate-100 hover:bg-slate-800 h-8 w-8 p-0 disabled:opacity-20"><Copy className="h-3.5 w-3.5" /></Button>
                          <Button size="sm" variant="ghost" aria-label="ลบช่อง" disabled={segs.length <= 4}
                            onClick={() => setSegs(segs.filter((_, j) => j !== i))}
                            className="text-rose-300 hover:text-rose-200 hover:bg-rose-950/40 h-8 px-2 disabled:opacity-30"><Trash2 className="h-4 w-4" /></Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <Button size="sm" variant="outline" onClick={addSeg} disabled={segs.length >= 12}
              className="mt-3 border-emerald-700/60 text-emerald-300 hover:bg-emerald-950/40">
              <Plus className="h-4 w-4 mr-1" /> เพิ่มช่องรางวัล ({segs.length}/12)
            </Button>
            <p className="text-[11px] text-slate-500 mt-2">เงื่อนไข: 4–12 ช่อง · ทุกช่องต้องมีรางวัลเหรียญหรือ XP ชนิดเดียว · ป้ายยาวได้ 14 ตัวอักษร (แนะนำอิโมจินำหน้า) · ตั้งโอกาสเป็น % ได้ละเอียดถึง 0.01%</p>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

/* ═══ v9.21 — กิจกรรมการหมุนล่าสุด (จาก beacon wheel_spin ทุกเครื่อง) ═══ */
function fmtAgoWheel(at: string): string {
  const d = new Date(at)
  const sec = Math.max(0, Math.floor((Date.now() - d.getTime()) / 1000))
  if (sec < 60) return "เมื่อสักครู่"
  if (sec < 3600) return Math.floor(sec / 60) + " นาทีที่แล้ว"
  if (sec < 86400) return Math.floor(sec / 3600) + " ชม.ที่แล้ว"
  return d.toLocaleDateString("th-TH", { day: "numeric", month: "short" })
}
function fmtWheelRes(res: string): string {
  const m = /^([cx])([0-9]{1,6})$/.exec(res)
  if (!m) return res || "-"
  return m[1] === "c" ? "🪙 " + parseInt(m[2], 10).toLocaleString() : "⚡ " + parseInt(m[2], 10).toLocaleString() + " XP"
}
function WheelRecent({ stats }: { stats?: WheelStat }) {
  const rows = stats?.recent ?? []
  return (
    <Card className="bg-slate-900/70 border-slate-800/80">
      <CardHeader className="pb-2 border-b border-slate-800/60">
        <CardTitle className="text-sm flex items-center gap-2.5">
          <span className={"h-7 w-7 rounded-lg grid place-items-center ring-1 ring-inset shrink-0 " + TONE.emerald}>
            <Activity className="h-3.5 w-3.5" aria-hidden />
          </span>
          กิจกรรมการหมุนล่าสุด
          <span className="text-slate-500 font-normal">(สดจากเกมทุกเครื่อง — 12 รายการ)</span>
        </CardTitle>
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <EmptyState icon={FerrisWheel} title="ยังไม่มีการหมุน" desc="เมื่อผู้เล่นหมุนกงล้อในเกม (v9.21.0+) ทุกครั้งจะส่งผลมาที่นี่แบบเรียลไทม์" />
        ) : (
          <div className={SCROLL_CLS + " overflow-x-auto max-h-[360px]"}>
            <Table>
              <TableHeader><TableRow className="border-slate-800/80 bg-slate-950/60 hover:bg-slate-950/60">
                <TableHead>ผู้เล่น (cid)</TableHead><TableHead>รางวัล</TableHead><TableHead>ประเภทหมุน</TableHead><TableHead>เวอร์ชันเกม</TableHead><TableHead>เมื่อ</TableHead>
              </TableRow></TableHeader>
              <TableBody>
                {rows.map((r, i) => (
                  <TableRow key={i} className="border-slate-800/80 hover:bg-slate-800/30">
                    <TableCell className="font-mono text-xs text-slate-300">{r.cid.slice(0, 10)}…</TableCell>
                    <TableCell className="font-bold text-slate-100">{fmtWheelRes(r.res)}</TableCell>
                    <TableCell>
                      <Badge variant="outline" className={r.mode === "free"
                        ? "border-emerald-700/60 text-emerald-300"
                        : "border-amber-700/60 text-amber-300"}>
                        {r.mode === "free" ? "ฟรีประจำวัน" : "จ่ายเหรียญ"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs text-slate-400 font-mono">v{r.v}</TableCell>
                    <TableCell className="text-xs text-slate-500">{fmtAgoWheel(r.at)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
