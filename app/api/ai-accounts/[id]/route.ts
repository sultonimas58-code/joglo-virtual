import db from "@/lib/db";
import { needActive } from "@/lib/auth";
import { dec, enc } from "@/lib/crypto";

type Acc = { id: number; user_id: number; provider: string; label: string; username_enc: string; password_enc: string; api_key_enc: string };
async function own(id: string, uid: number) {
  const a = db.prepare("SELECT * FROM ai_accounts WHERE id=?").get(id) as Acc | undefined;
  return a && a.user_id === uid ? a : null;
}
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { s, res } = await needActive();
  if (!s) return res!;
  const { id } = await params;
  const a = await own(id, s.uid);
  if (!a) return Response.json({ error: "Akun tidak ditemukan" }, { status: 404 });
  const b = await req.json();
  if (b.action === "open") {
    return Response.json({ ok: true, label: a.label, provider: a.provider, username: dec(a.username_enc), password: dec(a.password_enc) });
  }
  if (b.action === "update") {
    db.prepare("UPDATE ai_accounts SET label=? WHERE id=?").run(String(b.label || a.label).slice(0, 40), a.id);
    if (b.api_key && String(b.api_key).trim().length >= 8) db.prepare("UPDATE ai_accounts SET api_key_enc=? WHERE id=?").run(enc(String(b.api_key).trim()), a.id);
    if (typeof b.username === "string") db.prepare("UPDATE ai_accounts SET username_enc=?, password_enc=? WHERE id=?").run(enc(b.username), enc(String(b.password || "")), a.id);
    return Response.json({ ok: true });
  }
  return Response.json({ error: "aksi tidak dikenal" }, { status: 400 });
}
export async function DELETE(_r: Request, { params }: { params: Promise<{ id: string }> }) {
  const { s, res } = await needActive();
  if (!s) return res!;
  const { id } = await params;
  const a = await own(id, s.uid);
  if (!a) return Response.json({ error: "Akun tidak ditemukan" }, { status: 404 });
  db.prepare("DELETE FROM ai_accounts WHERE id=?").run(a.id);
  return Response.json({ ok: true });
}
