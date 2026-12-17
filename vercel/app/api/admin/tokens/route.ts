import { q, qa, run, makeCode, ready } from "@/lib/db";
import { needAdmin } from "@/lib/auth";
export async function GET() {
  await ready();
  const { res } = await needAdmin();
  if (res) return res;
  const tokens = await qa("SELECT t.*, u.username FROM tokens t LEFT JOIN users u ON u.id=t.user_id ORDER BY t.id DESC LIMIT 500");
  const sum = await q("SELECT COUNT(*)::int total, COALESCE(SUM(CASE WHEN user_id IS NULL AND status='active' THEN 1 ELSE 0 END),0)::int ready, COALESCE(SUM(CASE WHEN status='pending' THEN 1 ELSE 0 END),0)::int waiting FROM tokens");
  return Response.json({ tokens, sum });
}
export async function POST(req: Request) {
  const { res } = await needAdmin();
  if (res) return res;
  const b = await req.json();
  const id = Number(b.id);
  if (b.action === "generate") {
    const n = Math.min(200, Math.max(1, Number(b.count) || 1));
    const qt = Math.min(10000, Math.max(1, Number(b.quota) || 10));
    const made: string[] = [];
    for (let i = 0; i < n; i++) {
      let c = makeCode();
      while (await q("SELECT 1 FROM tokens WHERE code=$1", [c])) c = makeCode();
      await run("INSERT INTO tokens (code,quota,status,buyer_note) VALUES ($1,$2,'active',$3)", [c, qt, String(b.note || "").slice(0, 80)]);
      made.push(c);
    }
    return Response.json({ ok: true, made });
  }
  const t = (await q("SELECT * FROM tokens WHERE id=$1", [id])) as { id: number; user_id: number | null; status: string } | undefined;
  if (!t) return Response.json({ error: "Token tidak ditemukan" }, { status: 404 });
  if (b.action === "block") await qa("UPDATE tokens SET status=$1 WHERE id=$2", [t.status === "blocked" ? "active" : "blocked", id]);
  else if (b.action === "quota") await qa("UPDATE tokens SET quota=$1 WHERE id=$2", [Math.max(0, Number(b.quota) || 0), id]);
  else if (b.action === "note") await qa("UPDATE tokens SET buyer_note=$1 WHERE id=$2", [String(b.note || "").slice(0, 80), id]);
  else if (b.action === "delete") {
    if (t.user_id) return Response.json({ error: "Token terikat ke user. Blokir saja, atau hapus user dulu." }, { status: 400 });
    await qa("DELETE FROM tokens WHERE id=$1", [id]);
  } else if (b.action === "reset") await qa("UPDATE tokens SET used=0 WHERE id=$1", [id]);
  else return Response.json({ error: "aksi tidak dikenal" }, { status: 400 });
  return Response.json({ ok: true });
}
