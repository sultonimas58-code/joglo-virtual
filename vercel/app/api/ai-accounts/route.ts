import { q, qa, run, ready } from "@/lib/db";
import { needActive, userToken } from "@/lib/auth";
import { enc } from "@/lib/crypto";
import { getProvider } from "@/lib/providers";

const mask = (s: string) => (s ? s.slice(0, 3) + "••••" + s.slice(-3) : "");
async function accountCap() {
  const r = (await q("SELECT value FROM settings WHERE key='token_cap'")) as { value: string } | undefined;
  return Math.max(1, Math.min(10, Number(r?.value) || 3));
}
export async function GET() {
  await ready();
  const { s, res } = await needActive();
  if (!s) return res!;
  const rows = (await qa("SELECT id,provider,label,username_enc,api_key_enc,created_at FROM ai_accounts WHERE user_id=$1 ORDER BY id", [s.uid])) as
    { id: number; provider: string; label: string; username_enc: string; api_key_enc: string }[];
  const t = s.role === "admin" ? null : await userToken(s.uid);
  const { dec } = await import("@/lib/crypto");
  return Response.json({
    max: await accountCap(),
    token: t ? { code: t.code, quota: t.quota, used: t.used, left: Math.max(0, t.quota - t.used) } : null,
    accounts: rows.map((r) => ({ id: r.id, provider: r.provider, label: r.label, username: dec(r.username_enc), keyMask: mask(dec(r.api_key_enc)), hasKey: !!r.api_key_enc })),
  });
}
export async function POST(req: Request) {
  await ready();
  const { s, res } = await needActive();
  if (!s) return res!;
  const b = await req.json();
  const p = getProvider(String(b.provider || ""));
  if (!p) return Response.json({ error: "Pilih layanan AI yang benar" }, { status: 400 });
  if (!b.label || !String(b.label).trim()) return Response.json({ error: "Nama akun wajib diisi" }, { status: 400 });
  if (!b.api_key || String(b.api_key).trim().length < 8) return Response.json({ error: `Isi kunci API ${p.name} (wajib untuk generate)` }, { status: 400 });
  if (p.login && (!b.username || String(b.username).trim().length < 3)) return Response.json({ error: `Masukkan username/email akun ${p.name}` }, { status: 400 });
  if (p.login && (!b.password || String(b.password).length < 4)) return Response.json({ error: `Masukkan password akun ${p.name}` }, { status: 400 });
  const n = Number(((await q("SELECT COUNT(*)::int c FROM ai_accounts WHERE user_id=$1", [s.uid])) as { c: number }).c);
  const cap = await accountCap();
  if (n >= cap) return Response.json({ error: `Maksimal ${cap} akun AI per token` }, { status: 400 });
  if (p.key === "manus") {
    try {
      const r = await fetch("https://api.manus.ai/v2/user.me", { headers: { "x-manus-api-key": String(b.api_key).trim() }, signal: AbortSignal.timeout(10000) });
      if (r.status === 401 || r.status === 403) return Response.json({ error: "API key Manus tidak valid" }, { status: 400 });
    } catch { /* jaringan belum siap: simpan tetap */ }
  }
  await run("INSERT INTO ai_accounts (user_id,provider,label,username_enc,password_enc,api_key_enc) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id", [s.uid, p.key, String(b.label).slice(0, 40), enc(String(b.username || "")), enc(String(b.password || "")), enc(String(b.api_key).trim())]);
  return Response.json({ ok: true, first: n === 0 });
}
