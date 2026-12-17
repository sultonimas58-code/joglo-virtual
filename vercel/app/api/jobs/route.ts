import { q, qa, run, ready } from "@/lib/db";
import { needActive, userToken } from "@/lib/auth";
import { getProvider } from "@/lib/providers";
import { tick } from "@/lib/worker";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

export async function GET() {
  const { s, res } = await needActive();
  if (!s) return res!;
  // jalankan/cek pekerjaan (versi Vercel: dipicu polling browser). Hasil ditampilkan walau tick belum selesai.
  const t = tick().catch(() => {});
  await Promise.race([t, new Promise((r) => setTimeout(r, 12_000))]);
  const rows = (await qa("SELECT id,provider,kind,ratio,duration,prompt,status,progress,error,created_at FROM jobs WHERE user_id=$1 ORDER BY id DESC LIMIT 40", [s.uid])) as Record<string, unknown>[];
  return Response.json({ jobs: rows.map((r) => ({ ...r, result: r.status === "done" ? `/api/stream/${r.id}` : "" })) });
}

export async function POST(req: Request) {
  await ready();
  const { s, res } = await needActive();
  if (!s) return res!;
  const b = await req.json();
  const acc = (await q("SELECT * FROM ai_accounts WHERE id=$1 AND user_id=$2", [b.ai_account_id, s.uid])) as { id: number; provider: string; api_key_enc: string } | undefined;
  if (!acc) return Response.json({ error: "Pilih akun AI milik Anda" }, { status: 400 });
  if (!acc.api_key_enc) return Response.json({ error: "Akun ini belum punya kunci API" }, { status: 400 });
  const p = getProvider(acc.provider);
  if (!p) return Response.json({ error: "Provider tidak dikenal" }, { status: 400 });
  const kind = b.kind === "image" ? "image" : "video";
  if (kind === "image" && !p.image) return Response.json({ error: "Provider ini belum mendukung gambar" }, { status: 400 });
  const ratio = p.ratios.includes(b.ratio) ? b.ratio : p.ratios[0];
  const dur = p.durations.includes(Number(b.duration)) ? Number(b.duration) : 5;
  const prompt = String(b.prompt || "").trim();
  if (prompt.length < 3) return Response.json({ error: "Tulis prompt permintaan Anda" }, { status: 400 });
  if (prompt.length > 3000) return Response.json({ error: "Prompt maksimal 3000 karakter" }, { status: 400 });
  const character = String(b.character || "");
  if (character.length > 4_200_000) return Response.json({ error: "Gambar karakter terlalu besar (maks 3 MB)" }, { status: 400 });
  if (s.role !== "admin") {
    const t = await userToken(s.uid);
    if (!t) return Response.json({ error: "Token Anda belum aktif. Hubungi admin." }, { status: 403 });
    if (t.used >= t.quota) return Response.json({ error: "Kuota token habis. Login sendiri ke akun AI Anda, atau beli token baru via WA." }, { status: 402 });
    await qa("UPDATE tokens SET used=used+1 WHERE id=$1", [t.id]);
  }
  const r = await run("INSERT INTO jobs (user_id,ai_account_id,provider,kind,ratio,duration,prompt,character_b64) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id", [s.uid, acc.id, acc.provider, kind, ratio, dur, prompt, character]);
  void tick().catch(() => {});
  return Response.json({ ok: true, id: r.id });
}
