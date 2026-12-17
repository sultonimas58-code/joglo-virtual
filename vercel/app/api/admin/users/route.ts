import bcrypt from "bcryptjs";
import { q, qa, run, makeCode, ready } from "@/lib/db";
import { needAdmin } from "@/lib/auth";
export async function GET() {
  await ready();
  const { res } = await needAdmin();
  if (res) return res;
  const users = await qa(
    `SELECT users.id, users.username, users.role, users.status, users.created_at, users.last_login,
      tokens.code, tokens.quota, tokens.used, tokens.status AS token_status,
      (SELECT COUNT(*)::int FROM ai_accounts a WHERE a.user_id=users.id) AS accounts,
      (SELECT COUNT(*)::int FROM jobs j WHERE j.user_id=users.id) AS jobs
     FROM users LEFT JOIN tokens ON tokens.user_id = users.id GROUP BY users.id, tokens.code, tokens.quota, tokens.used, tokens.status ORDER BY users.id`
  );
  return Response.json({ users });
}
export async function POST(req: Request) {
  const { s, res } = await needAdmin();
  if (res) return res;
  const b = await req.json();
  const id = Number(b.id);
  const target = (await q("SELECT id FROM users WHERE id=$1", [id])) as { id: number } | undefined;
  if (!target) return Response.json({ error: "User tidak ditemukan" }, { status: 404 });
  const isSelf = target.id === s!.uid;
  switch (b.action) {
    case "approve": {
      await qa("UPDATE users SET status='active' WHERE id=$1", [id]);
      await qa("UPDATE tokens SET status='active', activated_at=COALESCE(activated_at,to_char(now(),'YYYY-MM-DD HH24:MI')) WHERE user_id=$1 AND status='pending'", [id]);
      const t = await q("SELECT code FROM tokens WHERE user_id=$1", [id]);
      if (!t) { let c = makeCode(); while (await q("SELECT 1 FROM tokens WHERE code=$1", [c])) c = makeCode(); await run("INSERT INTO tokens (code,quota,status,user_id,activated_at) VALUES ($1,$2,'active',$3,to_char(now(),'YYYY-MM-DD HH24:MI')) RETURNING id", [c, Number(b.quota) || 10, id]); }
      break;
    }
    case "block": {
      if (isSelf) return Response.json({ error: "Tidak bisa memblokir diri sendiri" }, { status: 400 });
      await qa("UPDATE users SET status='blocked' WHERE id=$1", [id]); break;
    }
    case "delete": {
      if (isSelf) return Response.json({ error: "Tidak bisa menghapus diri sendiri" }, { status: 400 });
      await qa("DELETE FROM jobs WHERE user_id=$1", [id]);
      await qa("DELETE FROM ai_accounts WHERE user_id=$1", [id]);
      await qa("UPDATE tokens SET user_id=NULL, status='active' WHERE user_id=$1", [id]);
      await qa("DELETE FROM users WHERE id=$1", [id]);
      break;
    }
    case "resetpw": {
      const np = String(b.password || "");
      if (np.length < 6) return Response.json({ error: "Password minimal 6 karakter" }, { status: 400 });
      await qa("UPDATE users SET password_hash=$1 WHERE id=$2", [bcrypt.hashSync(np, 10), id]); break;
    }
    case "role": await qa("UPDATE users SET role=$1 WHERE id=$2", [b.role === "admin" ? "admin" : "user", id]); break;
    case "create": {
      const u = String(b.username || "").trim().toLowerCase(), p = String(b.password || "");
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(u)) return Response.json({ error: "Email tidak valid" }, { status: 400 });
      if (p.length < 6) return Response.json({ error: "Password minimal 6 karakter" }, { status: 400 });
      if (await q("SELECT id FROM users WHERE username=$1", [u])) return Response.json({ error: "Email sudah terdaftar" }, { status: 409 });
      const r = await run("INSERT INTO users (username,password_hash,role,status) VALUES ($1,$2,'user','active') RETURNING id", [u, bcrypt.hashSync(p, 10)]);
      let c = makeCode(); while (await q("SELECT 1 FROM tokens WHERE code=$1", [c])) c = makeCode();
      await run("INSERT INTO tokens (code,quota,status,user_id,activated_at) VALUES ($1,$2,'active',$3,to_char(now(),'YYYY-MM-DD HH24:MI')) RETURNING id", [c, Number(b.quota) || 10, r.id]);
      break;
    }
    default: return Response.json({ error: "aksi tidak dikenal" }, { status: 400 });
  }
  return Response.json({ ok: true });
}
