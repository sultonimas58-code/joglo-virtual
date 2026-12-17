import bcrypt from "bcryptjs";
import db from "@/lib/db";
import { needActive } from "@/lib/auth";

export async function POST(req: Request) {
  const { s, res } = await needActive();
  if (!s) return res!;
  const { current, next } = await req.json();
  const u = db.prepare("SELECT password_hash FROM users WHERE id=?").get(s.uid) as { password_hash: string };
  if (!bcrypt.compareSync(String(current || ""), u.password_hash)) return Response.json({ error: "Password lama salah" }, { status: 400 });
  if (!next || String(next).length < 6) return Response.json({ error: "Password baru minimal 6 karakter" }, { status: 400 });
  db.prepare("UPDATE users SET password_hash=? WHERE id=?").run(bcrypt.hashSync(String(next), 10), s.uid);
  return Response.json({ ok: true });
}
