import db from "@/lib/db";
import { needAdmin } from "@/lib/auth";

export async function GET() {
  const { res } = await needAdmin();
  if (res) return res;
  const settings: Record<string, string> = {};
  (db.prepare("SELECT * FROM settings").all() as { key: string; value: string }[]).forEach((r) => (settings[r.key] = r.value));
  return Response.json({ settings });
}
const ALLOWED = ["title", "tagline", "wa_number", "wa_message", "license", "token_cap", "vpn_label", "tg_username"];
export async function POST(req: Request) {
  const { res } = await needAdmin();
  if (res) return res;
  const b = (await req.json()) as Record<string, string>;
  const up = db.prepare("INSERT INTO settings (key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value");
  for (const k of ALLOWED) if (k in b) up.run(k, String(b[k]).slice(0, 300));
  return Response.json({ ok: true });
}
