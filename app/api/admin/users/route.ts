import bcrypt from "bcryptjs";
import db, { makeCode } from "@/lib/db";
import { needAdmin } from "@/lib/auth";

export async function GET() {
  const { res } = await needAdmin();
  if (res) return res;
  const users = db.prepare(
    `SELECT users.id, users.username, users.role, users.status, users.created_at, users.last_login,
      tokens.code, tokens.quota, tokens.used, tokens.status AS token_status,
      (SELECT COUNT(*) FROM ai_accounts a WHERE a.user_id=users.id) AS accounts,
      (SELECT COUNT(*) FROM jobs j WHERE j.user_id=users.id) AS jobs
     FROM users LEFT JOIN tokens ON tokens.user_id = users.id GROUP BY users.id ORDER BY users.id`
  ).all();
  return Response.json({ users });
}

export async function POST(req: Request) {
  const { s, res } = await needAdmin();
  if (res) return res;
  const b = await req.json();
  const id = Number(b.id);
  const target = db.prepare("SELECT id FROM users WHERE id=?").get(id) as { id: number } | undefined;
  if (!target) return Response.json({ error: "User tidak ditemukan" }, { status: 404 });
  const isSelf = target.id === s!.uid;
  switch (b.action) {
    case "approve": {
      db.transaction(() => {
        db.prepare("UPDATE users SET status='active' WHERE id=? AND role='user'").run(id);
        db.prepare("UPDATE tokens SET status='active', activated_at=COALESCE(activated_at,CURRENT_TIMESTAMP) WHERE user_id=? AND status='pending'").run(id);
        const t = db.prepare("SELECT id FROM tokens WHERE user_id=?").get(id);
        if (!t) {
          let c = makeCode();
          while (db.prepare("SELECT 1 FROM tokens WHERE code=?").get(c)) c = makeCode();
          db.prepare("INSERT INTO tokens (code,quota,status,user_id,activated_at) VALUES (?,?,?,?,CURRENT_TIMESTAMP)").run(c, Number(b.quota) || 10, "active", id);
        }
      })();
      break;
    }
    case "block": {
      if (isSelf) return Response.json({ error: "Tidak bisa memblokir diri sendiri" }, { status: 400 });
      db.prepare("UPDATE users SET status='blocked' WHERE id=?").run(id);
      db.prepare("UPDATE tokens SET status='blocked' WHERE user_id=?").run(id);
      break;
    }
    case "delete": {
      if (isSelf) return Response.json({ error: "Tidak bisa menghapus diri sendiri" }, { status: 400 });
      db.prepare("DELETE FROM jobs WHERE user_id=?").run(id);
      db.prepare("DELETE FROM ai_accounts WHERE user_id=?").run(id);
      db.prepare("UPDATE tokens SET user_id=NULL, status='active' WHERE user_id=?").run(id);
      db.prepare("DELETE FROM users WHERE id=?").run(id);
      break;
    }
    case "resetpw": {
      const np = String(b.password || "");
      if (np.length < 6) return Response.json({ error: "Password minimal 6 karakter" }, { status: 400 });
      db.prepare("UPDATE users SET password_hash=? WHERE id=?").run(bcrypt.hashSync(np, 10), id); break;
    }
    case "role": db.prepare("UPDATE users SET role=? WHERE id=?").run(b.role === "admin" ? "admin" : "user", id); break;
    case "create": {
      const u = String(b.username || "").trim().toLowerCase(), p = String(b.password || "");
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(u)) return Response.json({ error: "Email tidak valid" }, { status: 400 });
      if (p.length < 6) return Response.json({ error: "Password minimal 6 karakter" }, { status: 400 });
      if (db.prepare("SELECT id FROM users WHERE username=?").get(u)) return Response.json({ error: "Email sudah terdaftar" }, { status: 409 });
      const r = db.prepare("INSERT INTO users (username,password_hash,role,status) VALUES (?,?,?,?)").run(u, bcrypt.hashSync(p, 10), "user", "active");
      let c = makeCode(); while (db.prepare("SELECT 1 FROM tokens WHERE code=?").get(c)) c = makeCode();
      db.prepare("INSERT INTO tokens (code,quota,status,user_id,activated_at) VALUES (?,?,?,?,CURRENT_TIMESTAMP)").run(c, Number(b.quota) || 10, "active", Number(r.lastInsertRowid));
      break;
    }
    default: return Response.json({ error: "aksi tidak dikenal" }, { status: 400 });
  }
  return Response.json({ ok: true });
}
