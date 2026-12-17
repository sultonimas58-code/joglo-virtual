import bcrypt from "bcryptjs";
import { q, run, makeCode, ready } from "@/lib/db";
export async function POST(req: Request) {
  await ready();
  const { username, password, code } = await req.json().catch(() => ({}));
  const u = String(username || "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(u)) return Response.json({ error: "Email tidak valid" }, { status: 400 });
  if (!password || String(password).length < 6) return Response.json({ error: "Password minimal 6 karakter" }, { status: 400 });
  if (await q("SELECT id FROM users WHERE username=$1", [u])) return Response.json({ error: "Email sudah terdaftar" }, { status: 409 });
  const hash = bcrypt.hashSync(String(password), 10);
  const c = String(code || "").trim().toUpperCase();
  if (c) {
    const t = (await q("SELECT * FROM tokens WHERE code=$1 AND status='active' AND user_id IS NULL", [c])) as { id: number } | undefined;
    if (!t) return Response.json({ error: "Token tidak valid atau sudah dipakai. Cek kembali token dari admin." }, { status: 400 });
    const r = await run("INSERT INTO users (username,password_hash,role,status) VALUES ($1,$2,'user','active') RETURNING id", [u, hash]);
    await run("UPDATE tokens SET user_id=$1, activated_at=to_char(now(),'YYYY-MM-DD HH24:MI') WHERE id=$2", [r.id, t.id]);
    return Response.json({ ok: true, active: true, token: c, message: "Daftar berhasil. Akun langsung aktif." });
  }
  const r = await run("INSERT INTO users (username,password_hash,role,status) VALUES ($1,$2,'user','pending') RETURNING id", [u, hash]);
  let tc = makeCode();
  while (await q("SELECT 1 FROM tokens WHERE code=$1", [tc])) tc = makeCode();
  await run("INSERT INTO tokens (code,quota,status,user_id) VALUES ($1,$2,'pending',$3)", [tc, 10, r.id]);
  return Response.json({ ok: true, active: false, token: tc, message: "Daftar berhasil. Kirim token ini ke admin untuk diaktifkan." });
}
