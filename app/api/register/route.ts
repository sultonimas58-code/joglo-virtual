import bcrypt from "bcryptjs";
import db, { makeCode } from "@/lib/db";

export async function POST(req: Request) {
  const { username, password, code } = await req.json().catch(() => ({}));
  const u = String(username || "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(u)) return Response.json({ error: "Email tidak valid" }, { status: 400 });
  if (!password || String(password).length < 6) return Response.json({ error: "Password minimal 6 karakter" }, { status: 400 });
  if (db.prepare("SELECT id FROM users WHERE username=?").get(u)) return Response.json({ error: "Email sudah terdaftar" }, { status: 409 });

  const hash = bcrypt.hashSync(String(password), 10);
  const c = String(code || "").trim().toUpperCase();
  if (c) {
    const t = db.prepare("SELECT * FROM tokens WHERE code=? AND status='active' AND user_id IS NULL").get(c) as { id: number } | undefined;
    if (!t) return Response.json({ error: "Token tidak valid atau sudah dipakai. Cek kembali token dari admin." }, { status: 400 });
    const r = db.prepare("INSERT INTO users (username,password_hash,role,status) VALUES (?,?,?,?)").run(u, hash, "user", "active");
    db.prepare("UPDATE tokens SET user_id=?, activated_at=CURRENT_TIMESTAMP WHERE id=?").run(Number(r.lastInsertRowid), t.id);
    return Response.json({ ok: true, active: true, token: c, message: "Daftar berhasil. Akun langsung aktif." });
  }
  // tanpa kode: sistem membuatkan token khusus, menunggu aktivasi admin
  const r = db.prepare("INSERT INTO users (username,password_hash,role,status) VALUES (?,?,?,?)").run(u, hash, "user", "pending");
  let tc = makeCode();
  while (db.prepare("SELECT 1 FROM tokens WHERE code=?").get(tc)) tc = makeCode();
  db.prepare("INSERT INTO tokens (code,quota,status,user_id) VALUES (?,?,?,?)").run(tc, 10, "pending", Number(r.lastInsertRowid));
  return Response.json({ ok: true, active: false, token: tc, message: "Daftar berhasil. Kirim token ini ke admin untuk diaktifkan." });
}
