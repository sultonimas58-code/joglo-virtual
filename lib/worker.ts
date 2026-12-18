import fs from "fs";
import path from "path";
import db, { UPLOAD_DIR } from "./db";
import { dec } from "./crypto";
import { getProvider } from "./providers";
import { fetchForUser } from "./user-proxy";

type Job = {
  id: number; user_id: number; ai_account_id: number; provider: string; kind: "image" | "video";
  ratio: string; duration: number; prompt: string; character_path: string; status: string;
  progress: number; error: string; external_id: string; phase: string; stream_kind: string; stream_ref: string; result_b64: string;
};

const set = (id: number, f: Partial<Job>) => {
  const keys = Object.keys(f);
  if (!keys.length) return;
  db.prepare(`UPDATE jobs SET ${keys.map((k) => k + "=?").join(",")}, updated_at=CURRENT_TIMESTAMP WHERE id=?`).run(...keys.map((k) => (f as Record<string, unknown>)[k]), id);
};
const apiKeyOf = (accountId: number) => {
  const a = db.prepare("SELECT api_key_enc FROM ai_accounts WHERE id=?").get(accountId) as { api_key_enc: string } | undefined;
  return a ? dec(a.api_key_enc) : "";
};
function charDataUrl(p: string): string | null {
  if (!p) return null;
  const f = path.join(UPLOAD_DIR, p);
  try {
    const b = fs.readFileSync(f);
    const ext = p.toLowerCase().endsWith(".png") ? "png" : p.toLowerCase().match(/\.(webp|gif)$/) ? RegExp.$1 : "jpeg";
    return `data:image/${ext};base64,${b.toString("base64")}`;
  } catch { return null; }
}
// Gambar kecil disimpan sebagai base64 di database. Video TIDAK disimpan: hanya referensi untuk diproxy.
async function saveImage(job: Job, b64: string) { set(job.id, { status: "done", progress: 100, result_b64: b64, stream_kind: "inline" }); }
async function linkVideo(job: Job, kind: string, ref: string) { set(job.id, { status: "done", progress: 100, stream_kind: kind, stream_ref: ref }); }
async function fail(job: Job, msg: string, code = "") {
  set(job.id, { status: "failed", error: msg.slice(0, 500) });
  const t = db.prepare("SELECT id FROM tokens WHERE user_id=? AND status='active' ORDER BY id DESC LIMIT 1").get(job.user_id) as { id: number } | undefined;
  if (t && job.status !== "done") db.prepare("UPDATE tokens SET used=MAX(0,used-1) WHERE id=?").run(t.id); // kuota kembali saat gagal
  console.log(`[joglo] job ${job.id} gagal ${code}: ${msg}`);
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/* ---------------- MUSE (Meta Model API) ---------------- */
async function museStart(job: Job, key: string) {
  const base = process.env.MUSE_BASE || "https://api.meta.ai/v1";
  if (job.kind === "image") {
    const r = await fetchForUser(job.user_id, `${base}/images/generations`, {
      method: "POST", headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify({ model: "muse-image-2.0", prompt: job.prompt, size: museSize(job.ratio) }),
    });
    if (!r.ok) throw new Error(await errText(r));
    const j = await r.json();
    const b64 = j.data?.[0]?.b64_json;
    if (!b64) throw new Error("Respons gambar tidak memuat data");
    await saveImage(job, b64);
    return;
  }
  const body: Record<string, unknown> = { model: "muse-video-2.0", prompt: job.prompt, duration: job.duration, ratio: job.ratio, safety_identifier: "jg" + job.user_id };
  const img = charDataUrl(job.character_path);
  if (img) {
    body.reference_images = [{ image_url: img }];
    body.prompt = `Gunakan karakter dari @Image1. ${job.prompt}`;
  }
  const r = await fetchForUser(job.user_id, `${base}/videos`, { method: "POST", headers: { authorization: `Bearer ${key}`, "content-type": "application/json" }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error(await errText(r));
  const j = await r.json();
  set(job.id, { external_id: j.id, phase: "video" });
}
const museSize = (ratio: string) => (ratio === "9:16" ? "1024x1792" : ratio === "1:1" ? "1024x1024" : "1792x1024");

/* ---------------- OPENAI ---------------- */
async function openaiStart(job: Job, key: string) {
  const base = process.env.OPENAI_BASE || "https://api.openai.com/v1";
  if (job.kind === "image") {
    const r = await fetchForUser(job.user_id, `${base}/images/generations`, {
      method: "POST", headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify({ model: "gpt-image-1", prompt: job.prompt, size: job.ratio === "9:16" ? "1024x1536" : job.ratio === "1:1" ? "1024x1024" : "1536x1024" }),
    });
    if (!r.ok) throw new Error(await errText(r));
    const j = await r.json();
    const b64 = j.data?.[0]?.b64_json;
    if (!b64) throw new Error("Respons gambar tidak memuat data");
    await saveImage(job, b64);
    return;
  }
  const secs = job.duration >= 30 ? "12" : job.duration >= 15 ? "12" : job.duration >= 10 ? "8" : "4";
  const size = job.ratio === "9:16" ? "720x1280" : job.ratio === "1:1" ? "720x720" : "1280x720";
  const r = await fetchForUser(job.user_id, `${base}/videos`, {
    method: "POST", headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
    body: JSON.stringify({ model: "sora-2", prompt: job.prompt, seconds: secs, size }),
  });
  if (!r.ok) throw new Error(await errText(r));
  const j = await r.json();
  set(job.id, { external_id: j.id, phase: "video", error: "" });
}
async function openaiPoll(job: Job, key: string) {
  const r = await fetchForUser(job.user_id, `${process.env.OPENAI_BASE || "https://api.openai.com/v1"}/videos/${job.external_id}`, { headers: { authorization: `Bearer ${key}` } });
  if (!r.ok) throw new Error(await errText(r));
  const j = await r.json();
  if (j.status === "failed") throw new Error(j.error?.message || "Render video gagal");
  if (j.progress) set(job.id, { progress: Math.max(5, Math.min(95, Math.round(j.progress))) });
  if (j.status === "completed") { await linkVideo(job, "openai", job.external_id); return true; }
  return false;
}

/* ---------------- MANUS ---------------- */
async function manusStart(job: Job, key: string) {
  const kindTxt = job.kind === "image" ? "gambar (PNG/JPG)" : `video MP4 ${job.duration} detik`;
  const prompt = `Buatkan ${kindTxt} dari permintaan berikut. Rasio ${job.ratio}. Permintaan user: "${job.prompt}". Hasil harus berupa ${job.kind === "image" ? "satu file gambar" : "satu file video MP4"} siap unduh, tanpa penjelasan tambahan.`;
  const content: Record<string, unknown>[] = [{ type: "text", text: prompt }];
  const r = await fetchForUser(job.user_id, "https://api.manus.ai/v2/task.create", {
    method: "POST", headers: { "x-manus-api-key": key, "content-type": "application/json" },
    body: JSON.stringify({ message: { content } }),
  });
  if (!r.ok) throw new Error(await errText(r));
  const j = await r.json();
  const id = j.task_id || j.task?.id || j.data?.task_id || j.id;
  if (!id) throw new Error("Tidak mendapat task_id dari Manus");
  set(job.id, { external_id: String(id), phase: "task" });
}
async function manusPoll(job: Job, key: string) {
  const h = { "x-manus-api-key": key, "content-type": "application/json" };
  const t = await fetchForUser(job.user_id, `https://api.manus.ai/v2/task.detail?task_id=${encodeURIComponent(job.external_id)}`, { headers: h });
  if (!t.ok) throw new Error(await errText(t));
  const d = await t.json();
  const td = d.task || d.data || d;
  const status = td.status || td.agent_status;
  if (status === "error") throw new Error("Tugas Manus gagal");
  if (status === "running" || status === "waiting" || td.has_running_background_jobs) { set(job.id, { progress: 30 }); return false; }
  const a = await fetchForUser(job.user_id, "https://api.manus.ai/v2/artifact.list", { method: "POST", headers: h, body: JSON.stringify({ task_id: job.external_id, limit: 50 }) });
  if (!a.ok) throw new Error(await errText(a));
  const aj = await a.json();
  const list: Record<string, string>[] = aj.artifacts || aj.data || [];
  const want = job.kind === "image" ? /\.(png|jpe?g|webp)$/i : /\.(mp4|mov)$/i;
  const hit = list.find((x) => want.test(x.filename || x.display_name || x.name || ""));
  if (!hit) { set(job.id, { progress: 70 }); return false; }
  const url = hit.download_url || hit.url;
  if (!url) throw new Error("Tautan hasil Manus tidak ditemukan");
  if (job.kind === "image") { const c = await fetchForUser(job.user_id, url); if (!c.ok) throw new Error("Gagal mengambil gambar dari Manus"); await saveImage(job, Buffer.from(await c.arrayBuffer()).toString("base64")); }
  else await linkVideo(job, "manus", url);
  return true;
}

async function errText(r: Response) {
  const t = await r.text().catch(() => "");
  try { const j = JSON.parse(t); return j.error?.message || j.message || t.slice(0, 300); } catch { return `${r.status} ${t.slice(0, 300)}`; }
}

/* ---------------- LOOP ---------------- */
let busy = false;
async function tick() {
  if (busy) return;
  busy = true;
  try {
    const queued = db.prepare("SELECT * FROM jobs WHERE status='queued' ORDER BY id LIMIT 2").all() as Job[];
    for (const job of queued) {
      set(job.id, { status: "running", progress: 5 });
      const key = apiKeyOf(job.ai_account_id);
      if (!key) { await fail(job, "Kunci API akun belum diisi"); continue; }
      try {
        if (job.provider === "muse") await museStart(job, key);
        else if (job.provider === "openai") await openaiStart(job, key);
        else if (job.provider === "manus") await manusStart(job, key);
        else await fail(job, "Provider tidak dikenal");
      } catch (e) { await fail(job, (e as Error).message); }
    }
    const running = db.prepare("SELECT * FROM jobs WHERE status='running' AND external_id!='' ORDER BY id LIMIT 20").all() as Job[];
    for (const job of running) {
      const key = apiKeyOf(job.ai_account_id);
      try {
        if (job.provider === "muse" && job.phase === "video") {
          const r = await fetchForUser(job.user_id, `${process.env.MUSE_BASE || "https://api.meta.ai/v1"}/videos/${job.external_id}`, { headers: { authorization: `Bearer ${key}` } });
          if (!r.ok) throw new Error(await errText(r));
          const v = await r.json();
          if (v.status === "failed") throw new Error(v.error?.message || "Render video gagal");
          if (v.status === "in_progress" || v.status === "queued") set(job.id, { progress: Math.min(90, (job.progress || 5) + 7) });
          if (v.status === "completed") await linkVideo(job, "muse", job.external_id);
        } else if (job.provider === "openai" && job.phase === "video") {
          await openaiPoll(job, key);
        } else if (job.provider === "manus" && job.phase === "task") {
          await manusPoll(job, key);
        }
      } catch (e) { await fail(job, (e as Error).message); }
    }
  } catch (e) { console.error("[joglo] worker", e); }
  finally { busy = false; }
}

declare global { var __jogloWorker: boolean | undefined }
export function startWorker() {
  if (globalThis.__jogloWorker) return;
  globalThis.__jogloWorker = true;
  console.log("[joglo] worker aktif");
  setInterval(tick, 8000);
  void tick();
}
void getProvider; void sleep;
