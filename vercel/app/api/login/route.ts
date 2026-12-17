import bcrypt from "bcryptjs";
import { q, qa, TS, ready } from "@/lib/db";
import { createSession } from "@/lib/auth";
type U = { id: number; username: string; password_hash: string; role: string; status: string };
export async function POST(req: Request) {
  await ready();
  const { username, password } = await req.json().catch(() => ({}));
  const u = (await q("SELECT * FROM users WHERE username=$1", [String(username || "").trim().toLowerCase()])) as U | undefined;
  if (!u || !bcrypt.compareSync(String(password || ""), u.password_hash)) {
    await new Promise((r) => setTimeout(r, 600));
    return Response.json({ error: "Email atau password salah" }, { status: 401 });
  }
  if (u.status === "pending") {
    const t = (await q("SELECT code FROM tokens WHERE user_id=$1", [u.id])) as { code: string } | undefined;
    return Response.json({ error: "Akun belum diaktifkan admin" + (t ? ` (token Anda: ${t.code})` : ""), status: "pending" }, { status: 403 });
  }
  if (u.status !== "active") return Response.json({ error: "Akun diblokir admin", status: u.status }, { status: 403 });
  await qa(`UPDATE users SET last_login=${TS} WHERE id=$1`, [u.id]);
  await createSession({ uid: u.id, username: u.username, role: u.role });
  return Response.json({ ok: true, role: u.role });
}
