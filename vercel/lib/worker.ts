import { q, qa, TS } from "./db";
import { dec } from "./crypto";

/**
 * Worker versi Vercel: tidak ada proses latar belakang. tick() dijalankan saat browser polling
 * (GET /api/jobs tiap beberapa detik). Setiap tick punya batas waktu supaya muat di limit fungsi Vercel.
 */
type Job = {
  id: number; user_id: number; ai_account_id: number; provider: string; kind: "image" | "video";
  ratio: string; duration: number; prompt: string; character_b64: string; status: string;
  progress: number; error: string; external_id: string; phase: string; stream_kind: string; stream_ref: string; result_b64: string;
};
const F = ["status", "progress", "error", "result_b64", "stream_kind", "stream_ref", "external_id", "phase"] as const;
const set = async (id: number, f: Partial<Job>) => {
  const keys = Object.keys(f).filter((k) => (F as readonly string[]).includes(k));
  if (!keys.length) return;
  const vals = keys.map((k) => (f as Record<string, unknown>)[k]);
  const ph = keys.map((_, i) => `$${i + 2}`).join(",");
  await qa(`UPDATE jobs SET ${keys.map((k, i) => `${k}=$${i + 2}`).join(",")}, updated_at=${TS} WHERE id=$1`, [id, ...vals]);
};
const apiKeyOf = async (accountId: number) => {
  const a = (await q("SELECT api_key_enc FROM ai_accounts WHERE id=$1", [accountId])) as { api_key_enc: string } | undefined;
  return a ? dec(a.api_key_enc) : "";
};
async function saveImage(job: Job, b64: string) { await set(job.id, { status: "done", progress: 100, result_b64: b64, stream_kind: "inline" }); }
async function linkVideo(job: Job, kind: string, ref: string) { await set(job.id, { status: "done", progress: 100, stream_kind: kind, stream_ref: ref }); }
async function fail(job: Job, msg: string) {
  await set(job.id, { status: "failed", error: msg.slice(0, 500) });
  const t = (await q("SELECT id FROM tokens WHERE user_id=$1 AND status='active' ORDER BY id DESC LIMIT 1", [job.user_id])) as { id: number } | undefined;
  if (t) await qa("UPDATE tokens SET used=GREATEST(0,used-1) WHERE id=$1", [t.id]);
}

/* ---------------- MUSE (Meta Model API) ---------------- */
const museSize = (ratio: string) => (ratio === "9:16" ? "1024x1792" : ratio === "1:1" ? "1024x1024" : "1792x1024");
async function museStart(job: Job, key: string) {
  const base = process.env.MUSE_BASE || "https://api.meta.ai/v1";
  if (job.kind === "image") {
    const r = await fetch(`${base}/images/generations`, {
      method: "POST", headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify({ model: "muse-image-2.0", prompt: job.prompt, size: museSize(job.ratio) }),
      signal: AbortSignal.timeout(50_000),
    });
    if (!r.ok) throw new Error(await errText(r));
    const j = await r.json();
    const b64 = j.data?.[0]?.b64_json;
    if (!b64) throw new Error("Respons gambar tidak memuat data");
    await saveImage(job, b64);
    return;
  }
  const body: Record<string, unknown> = { model: "muse-video-2.0", prompt: job.prompt, duration: job.duration, ratio: job.ratio, safety_identifier: "jg" + job.user_id };
  if (job.character_b64) { body.reference_images = [{ image_url: job.character_b64 }]; body.prompt = `Gunakan karakter dari @Image1. ${job.prompt}`; }
  const r = await fetch(`${base}/videos`, { method: "POST", headers: { authorization: `Bearer ${key}`, "content-type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(40_000) });
  if (!r.ok) throw new Error(await errText(r));
  const j = await r.json();
  await set(job.id, { external_id: j.id, phase: "video" });
}

/* ---------------- MANUS ---------------- */
async function manusStart(job: Job, key: string) {
  const kindTxt = job.kind === "image" ? "gambar (PNG/JPG)" : `video MP4 ${job.duration} detik`;
  const prompt = `Buatkan ${kindTxt} dari permintaan berikut. Rasio ${job.ratio}. Permintaan user: "${job.prompt}". Hasil harus berupa ${job.kind === "image" ? "satu file gambar" : "satu file video MP4"} siap unduh, tanpa penjelasan tambahan.`;
  const r = await fetch("https://api.manus.ai/v2/task.create", {
    method: "POST", headers: { "x-manus-api-key": key, "content-type": "application/json" },
    body: JSON.stringify({ message: { content: [{ type: "text", text: prompt }] } }),
    signal: AbortSignal.timeout(30_000),
  });
  if (!r.ok) throw new Error(await errText(r));
  const j = await r.json();
  const id = j.task_id || j.task?.id || j.data?.task_id || j.id;
  if (!id) throw new Error("Tidak mendapat task_id dari Manus");
  await set(job.id, { external_id: String(id), phase: "task" });
}
async function manusPoll(job: Job, key: string) {
  const h = { "x-manus-api-key": key, "content-type": "application/json" };
  const t = await fetch(`https://api.manus.ai/v2/task.detail?task_id=${encodeURIComponent(job.external_id)}`, { headers: h, signal: AbortSignal.timeout(20_000) });
  if (!t.ok) throw new Error(await errText(t));
  const d = await t.json();
  const td = d.task || d.data || d;
  const status = td.status || td.agent_status;
  if (status === "error") throw new Error("Tugas Manus gagal");
  if (status === "running" || status === "waiting" || td.has_running_background_jobs) { await set(job.id, { progress: 30 }); return false; }
  const a = await fetch("https://api.manus.ai/v2/artifact.list", { method: "POST", headers: h, body: JSON.stringify({ task_id: job.external_id, limit: 50 }), signal: AbortSignal.timeout(20_000) });
  if (!a.ok) throw new Error(await errText(a));
  const aj = await a.json();
  const list: Record<string, string>[] = aj.artifacts || aj.data || [];
  const want = job.kind === "image" ? /\.(png|jpe?g|webp)$/i : /\.(mp4|mov)$/i;
  const hit = list.find((x) => want.test(x.filename || x.display_name || x.name || ""));
  if (!hit) { await set(job.id, { progress: 70 }); return false; }
  const url = hit.download_url || hit.url;
  if (!url) throw new Error("Tautan hasil Manus tidak ditemukan");
  if (job.kind === "image") { const c = await fetch(url, { signal: AbortSignal.timeout(25_000) }); if (!c.ok) throw new Error("Gagal mengambil gambar dari Manus"); await saveImage(job, Buffer.from(await c.arrayBuffer()).toString("base64")); }
  else await linkVideo(job, "manus", url);
  return true;
}
async function errText(r: Response) {
  const t = await r.text().catch(() => "");
  try { const j = JSON.parse(t); return j.error?.message || j.message || t.slice(0, 300); } catch { return `${r.status} ${t.slice(0, 300)}`; }
}

/* ---------------- TICK ---------------- */
declare global { var __jgTick: Promise<void> | undefined }
export function tick() {
  if (globalThis.__jgTick) return globalThis.__jgTick;
  globalThis.__jgTick = run().finally(() => { globalThis.__jgTick = undefined; });
  return globalThis.__jgTick;
}
async function run() {
  const t0 = Date.now();
  const budget = 40_000;
  // 1) ambil 1 job antre
  const qj = await q("UPDATE jobs SET status='running', progress=5, updated_at=" + TS + " WHERE id=(SELECT id FROM jobs WHERE status='queued' ORDER BY id LIMIT 1) RETURNING *");
  if (qj) {
    const job = qj as Job;
    const key = await apiKeyOf(job.ai_account_id);
    if (!key) await fail(job, "Kunci API akun belum diisi");
    else {
      try {
        if (job.provider === "muse") await museStart(job, key);
        else if (job.provider === "manus") await manusStart(job, key);
        else await fail(job, "Provider tidak dikenal");
      } catch (e) { await fail(job, (e as Error).message); }
    }
  }
  // 2) cek job yang sedang berjalan
  const running = (await qa("SELECT * FROM jobs WHERE status='running' AND external_id<>'' ORDER BY id LIMIT 10")) as unknown as Job[];
  for (const job of running) {
    if (Date.now() - t0 > budget) break;
    const key = await apiKeyOf(job.ai_account_id);
    try {
      if (job.provider === "muse" && job.phase === "video") {
        const r = await fetch(`${process.env.MUSE_BASE || "https://api.meta.ai/v1"}/videos/${job.external_id}`, { headers: { authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(20_000) });
        if (!r.ok) throw new Error(await errText(r));
        const v = await r.json();
        if (v.status === "failed") throw new Error(v.error?.message || "Render video gagal");
        if (v.status === "in_progress" || v.status === "queued") await set(job.id, { progress: Math.min(90, (job.progress || 5) + 7) });
        if (v.status === "completed") await linkVideo(job, "muse", job.external_id);
      } else if (job.provider === "manus" && job.phase === "task") {
        await manusPoll(job, key);
      }
    } catch (e) { await fail(job, (e as Error).message); }
  }
}
