import { NextRequest, NextResponse } from "next/server";
import { execFile } from "child_process";
import { guard, clientIp, audit } from "@/lib/admin";
import { db } from "@/lib/db";
import { readManifest, lastPointer, PUBURL, PTR_TOPIC, ROOT } from "@/lib/server-info";

export const runtime = "nodejs";
export const maxDuration = 120;

export async function GET(req: NextRequest) {
  const g = await guard(req); if (g) return g;
  const history = await db.auditLog.findMany({
    where: { action: { in: ["publish.pointer", "publish.deploy"] } },
    orderBy: { id: "desc" }, take: 12,
  });
  return NextResponse.json({ manifest: readManifest(), puburl: PUBURL, ptrTopic: PTR_TOPIC, lastPtr: await lastPointer(), history });
}

export async function POST(req: NextRequest) {
  const g = await guard(req); if (g) return g;
  const ip = clientIp(req);

  let action = "", notes: string | null = null;
  try {
    const body = await req.json();
    action = typeof body?.action === "string" ? body.action : "";
    if (typeof body?.notes === "string") notes = body.notes;
  } catch { /* body ไม่ใช่ JSON */ }

  // ── 1) ประกาศ pointer ใหม่ (เร็ว — แค่ยิง ntfy ด้วย manifest ที่มีอยู่) ──
  if (action === "pointer") {
    const man = readManifest();
    if (!man) return NextResponse.json({ error: "ไม่พบ update-manifest.json ใน public/" }, { status: 400 });
    const target = `${PUBURL}/update-manifest.json`;
    try {
      // ยิงผ่าน curl (พิสูจน์แล้วว่าเน็ตผ่านจากเครื่องนี้) ด้วย JSON body หลบข้อจำกัด header ภาษาไทย
      const out = await new Promise<string>((resolve, reject) => {
        execFile("curl", ["-s", "-m", "20", "-H", "Content-Type: application/json",
          "--data", JSON.stringify({
            topic: PTR_TOPIC,
            title: `RPS update server ${man.version} (จากแดชบอร์ด)`,
            message: target,
            tags: ["arrow_heading_up"],
          }),
          "https://ntfy.sh/"],
          { timeout: 25000, maxBuffer: 1024 * 1024 },
          (err, stdout) => err ? reject(err) : resolve(stdout));
      });
      const o = JSON.parse(out) as { id?: string };
      const info = `v${man.version} → ${target} (ntfy id ${o.id ?? "?"})`;
      await db.setting.upsert({ where: { key: "lastPtr" }, update: { value: new Date().toISOString() }, create: { key: "lastPtr", value: new Date().toISOString() } });
      await audit("publish.pointer", info, ip);
      return NextResponse.json({ ok: true, info });
    } catch (e) {
      await audit("publish.pointer.fail", String(e).slice(0, 300), ip);
      return NextResponse.json({ error: "ยิง ntfy ไม่สำเร็จ" }, { status: 502 });
    }
  }

  // ── 2) deploy เต็มรูปแบบ (รันไปป์ไลน์ 6 ขั้นด้วยเวอร์ชัน+โน้ตจาก manifest ปัจจุบัน) ──
  if (action === "deploy") {
    const man = readManifest();
    if (!man) return NextResponse.json({ error: "ไม่พบ update-manifest.json — ไม่รู้เวอร์ชันที่จะปล่อย" }, { status: 400 });
    const ver = man.version;
    const useNotes = (notes && notes.trim()) || man.notes || ver;
    try {
      const out = await new Promise<string>((resolve, reject) => {
        execFile("bash", [`${ROOT}/scripts/deploy_publish.sh`, ver, useNotes],
          { timeout: 110000, maxBuffer: 4 * 1024 * 1024 },
          (err, stdout, stderr) => err ? reject(err) : resolve(stdout + stderr));
      });
      const tail = out.trim().split("\n").slice(-14).join("\n");
      await db.setting.upsert({ where: { key: "lastPtr" }, update: { value: new Date().toISOString() }, create: { key: "lastPtr", value: new Date().toISOString() } });
      await audit("publish.deploy", `v${ver} OK\n${tail}`, ip);
      return NextResponse.json({ ok: true, info: `deploy v${ver} สำเร็จ`, tail });
    } catch (e) {
      const msg = String((e as { stderr?: string; message?: string }).stderr || (e as Error).message || e);
      await audit("publish.deploy.fail", msg.slice(0, 1500), ip);
      return NextResponse.json({ error: "deploy ไม่สำเร็จ — ดูรายละเอียดในบันทึกกิจกรรม" }, { status: 500 });
    }
  }

  return NextResponse.json({ error: "action ไม่รู้จัก (ใช้ pointer หรือ deploy)" }, { status: 400 });
}
