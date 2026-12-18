import bcrypt from "bcryptjs";
import db, { makeCode } from "@/lib/db";

export async function POST(req: Request) {
  const { username, password } = await req.json().catch(() => ({}));
  const u = String(username || "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(u)) return Response.json({ error: "Email tidak valid" }, { status: 400 });
  if (!password || String(password).length < 6) return Response.json({ error: "Password minimal 6 karakter" }, { status: 400 });
  if (db.prepare("SELECT id FROM users WHERE username=?").get(u)) return Response.json({ error: "Email sudah terdaftar" }, { status: 409 });

  const hash = bcrypt.hashSync(String(password), 10);
  let token = "";
  try {
    db.transaction(() => {
      const r = db.prepare("INSERT INTO users (username,password_hash,role,status) VALUES (?,?,?,?)").run(u, hash, "user", "pending");
      const userId = Number(r.lastInsertRowid);
      token = makeCode();
      while (db.prepare("SELECT 1 FROM tokens WHERE code=?").get(token)) token = makeCode();
      db.prepare("INSERT INTO tokens (code,quota,status,user_id,buyer_note) VALUES (?,?,?,?,?)")
        .run(token, 10, "pending", userId, "Pendaftaran baru - menunggu persetujuan admin");
    })();
  } catch (error) {
    const exists = db.prepare("SELECT id FROM users WHERE username=?").get(u);
    if (exists) return Response.json({ error: "Email sudah terdaftar" }, { status: 409 });
    console.error("[joglo] registration failed:", error);
    return Response.json({ error: "Pendaftaran gagal. Silakan coba lagi." }, { status: 500 });
  }

  return Response.json({
    ok: true,
    active: false,
    token,
    status: "pending",
    message: "Pendaftaran berhasil. Token otomatis dibuat dan menunggu persetujuan admin. Anda dapat masuk setelah admin mengaktifkan akun dan token."
  });
}
