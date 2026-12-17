import db, { makeCode } from "@/lib/db";
import { needAdmin } from "@/lib/auth";

export async function GET() {
  const { res } = await needAdmin();
  if (res) return res;
  const tokens = db.prepare(
    "SELECT t.*, u.username FROM tokens t LEFT JOIN users u ON u.id=t.user_id ORDER BY t.id DESC LIMIT 500"
  ).all();
  const sum = db.prepare("SELECT COUNT(*) total, COALESCE(SUM(CASE WHEN user_id IS NULL AND status='active' THEN 1 ELSE 0 END),0) ready, COALESCE(SUM(CASE WHEN status='pending' THEN 1 ELSE 0 END),0) waiting FROM tokens").get();
  return Response.json({ tokens, sum });
}

export async function POST(req: Request) {
  const { res } = await needAdmin();
  if (res) return res;
  const b = await req.json();
  const id = Number(b.id);
  if (b.action === "generate") {
    const n = Math.min(200, Math.max(1, Number(b.count) || 1));
    const q = Math.min(10000, Math.max(1, Number(b.quota) || 10));
    const ins = db.prepare("INSERT INTO tokens (code,quota,status,buyer_note) VALUES (?,?,?,?)");
    const made: string[] = [];
    db.transaction(() => {
      for (let i = 0; i < n; i++) {
        let c = makeCode();
        while (db.prepare("SELECT 1 FROM tokens WHERE code=?").get(c)) c = makeCode();
        ins.run(c, q, "active", String(b.note || "").slice(0, 80));
        made.push(c);
      }
    })();
    return Response.json({ ok: true, made });
  }
  const t = db.prepare("SELECT * FROM tokens WHERE id=?").get(id) as { id: number; user_id: number | null; status: string } | undefined;
  if (!t) return Response.json({ error: "Token tidak ditemukan" }, { status: 404 });
  if (b.action === "block") db.prepare("UPDATE tokens SET status=? WHERE id=?").run(t.status === "blocked" ? "active" : "blocked", id);
  else if (b.action === "quota") db.prepare("UPDATE tokens SET quota=? WHERE id=?").run(Math.max(0, Number(b.quota) || 0), id);
  else if (b.action === "note") db.prepare("UPDATE tokens SET buyer_note=? WHERE id=?").run(String(b.note || "").slice(0, 80), id);
  else if (b.action === "delete") {
    if (t.user_id) return Response.json({ error: "Token terikat ke user. Blokir saja, atau hapus user dulu." }, { status: 400 });
    db.prepare("DELETE FROM tokens WHERE id=?").run(id);
  } else if (b.action === "reset") db.prepare("UPDATE tokens SET used=0 WHERE id=?").run(id);
  else return Response.json({ error: "aksi tidak dikenal" }, { status: 400 });
  return Response.json({ ok: true });
}
