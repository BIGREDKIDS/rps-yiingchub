import { createHash } from "crypto";
import { readFileSync, statSync, readdirSync } from "fs";
import path from "path";
import { db } from "@/lib/db";

/* ═══ อ่านสถานะระบบจริงจากไฟล์ + DB (Task 25) ═══ */

export const ROOT = "/home/z/my-project";
export const PUB = path.join(ROOT, "public");
export const DL = path.join(ROOT, "download");
export const PUBURL = "https://preview-chat-4acab608-b615-48ca-a5fc-6cd01f63aa9a.space-z.ai";
export const PTR_TOPIC = "rps-upd-9xK4vQ2mZe7TwR5sN3bH";

export function md5File(p: string): string {
  return createHash("md5").update(readFileSync(p)).digest("hex");
}

export type FileRow = {
  name: string; size: number; md5: string; mtime: string;
  matchSource: boolean | null; // true=ตรงกับ download/ null=ไม่มีไฟล์ต้นทาง
};

const SOURCE_MAP: Record<string, string | null> = {
  "game.html": "index.html",
  "RPS-App.apk": "RPS-App.apk",
  "update-manifest.json": "update-manifest.json",
};

export function filesList(): FileRow[] {
  let names: string[] = [];
  try { names = readdirSync(PUB).filter(f => statSync(path.join(PUB, f)).isFile()); } catch { /* public หาย */ }
  return names.sort().map(name => {
    const p = path.join(PUB, name);
    const st = statSync(p);
    const src = SOURCE_MAP[name];
    let matchSource: boolean | null = null;
    if (src) {
      const sp = path.join(DL, src);
      try { matchSource = md5File(sp) === md5File(p); } catch { matchSource = false; }
    }
    return { name, size: st.size, md5: md5File(p), mtime: st.mtime.toISOString(), matchSource };
  });
}

export type Manifest = { version: string; notes: string; html: { url: string }; apk: { url: string } };

export function readManifest(): Manifest | null {
  try {
    return JSON.parse(readFileSync(path.join(PUB, "update-manifest.json"), "utf-8")) as Manifest;
  } catch { return null; }
}

export function gameAppVersion(): string | null {
  try {
    const html = readFileSync(path.join(PUB, "game.html"), "utf-8");
    const m = html.match(/APP:"([0-9.]+)"/);
    return m ? m[1] : null;
  } catch { return null; }
}

export function apkInfo(): { size: number; md5: string; mtime: string } | null {
  try {
    const p = path.join(PUB, "RPS-App.apk");
    const st = statSync(p);
    return { size: st.size, md5: md5File(p), mtime: st.mtime.toISOString() };
  } catch { return null; }
}

export async function lastPointer(): Promise<string | null> {
  const row = await db.setting.findUnique({ where: { key: "lastPtr" } });
  return row?.value ?? null;
}

export async function bootStartOfToday(): Promise<Date> {
  const d = new Date(); d.setHours(0, 0, 0, 0); return d;
}
