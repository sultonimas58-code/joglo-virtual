import db from "@/lib/db";
import { needActive, userToken } from "@/lib/auth";
import { enc } from "@/lib/crypto";
import { getProvider } from "@/lib/providers";

const mask = (s: string) => (s ? s.slice(0, 3) + "••••" + s.slice(-3) : "");
export function accountCap() {
  const r = db.prepare("SELECT value FROM settings WHERE key='token_cap'").get() as { value: string } | undefined;
  return Math.max(1, Math.min(10, Number(r?.value) || 3));
}

export async function GET() {
  const { s, res } = await needActive();
  if (!s) return res!;
  const rows = db.prepare("SELECT id,provider,label,username_enc,api_key_enc,created_at FROM ai_accounts WHERE user_id=? ORDER BY id").all(s.uid) as
    { id: number; provider: string; label: string; username_enc: string; api_key_enc: string }[];
  const t = s.role === "admin" ? null : userToken(s.uid);
  const { dec } = await import("@/lib/crypto");
  return Response.json({
    max: accountCap(),
    token: t ? { code: t.code, quota: t.quota, used: t.used, left: Math.max(0, t.quota - t.used) } : null,
    accounts: rows.map((r) => ({ id: r.id, provider: r.provider, label: r.label, username: dec(r.username_enc), keyMask: mask(dec(r.api_key_enc)), hasKey: !!r.api_key_enc })),
  });
}

export async function POST(req: Request) {
  const { s, res } = await needActive();
  if (!s) return res!;
  const b = await req.json();
  const p = getProvider(String(b.provider || ""));
  if (!p) return Response.json({ error: "Pilih layanan AI yang benar" }, { status: 400 });
  if (!b.label || !String(b.label).trim()) return Response.json({ error: "Nama akun wajib diisi" }, { status: 400 });
  if (!b.api_key || String(b.api_key).trim().length < 8) return Response.json({ error: `Isi kunci API ${p.name} (wajib untuk generate)` }, { status: 400 });
  if (p.login && (!b.username || String(b.username).trim().length < 3)) return Response.json({ error: `Masukkan username/email akun ${p.name}` }, { status: 400 });
  if (p.login && (!b.password || String(b.password).length < 4)) return Response.json({ error: `Masukkan password akun ${p.name}` }, { status: 400 });
  const n = (db.prepare("SELECT COUNT(*) c FROM ai_accounts WHERE user_id=?").get(s.uid) as { c: number }).c;
  const cap = accountCap();
  if (n >= cap) return Response.json({ error: `Maksimal ${cap} akun AI per token` }, { status: 400 });
  if (p.key === "manus") {
    try {
      const r = await fetch("https://api.manus.ai/v2/user.me", { headers: { "x-manus-api-key": String(b.api_key).trim() }, signal: AbortSignal.timeout(10000) });
      if (r.status === 401 || r.status === 403) return Response.json({ error: "API key Manus tidak valid" }, { status: 400 });
    } catch { /* jaringan VPN belum siap: simpan tetap */ }
  }
  db.prepare("INSERT INTO ai_accounts (user_id,provider,label,username_enc,password_enc,api_key_enc) VALUES (?,?,?,?,?,?)")
    .run(s.uid, p.key, String(b.label).slice(0, 40), enc(String(b.username || "")), enc(String(b.password || "")), enc(String(b.api_key).trim()));
  const first = n === 0;
  return Response.json({ ok: true, first });
}
