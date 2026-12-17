import { qa, q, ready } from "@/lib/db";
import { needAdmin } from "@/lib/auth";
export async function GET() {
  await ready();
  const { res } = await needAdmin();
  if (res) return res;
  const settings: Record<string, string> = {};
  ((await qa("SELECT * FROM settings")) as { key: string; value: string }[]).forEach((r) => (settings[r.key] = r.value));
  return Response.json({ settings });
}
const ALLOWED = ["title", "tagline", "wa_number", "wa_message", "license", "token_cap", "vpn_label", "tg_username"];
export async function POST(req: Request) {
  const { res } = await needAdmin();
  if (res) return res;
  const b = (await req.json()) as Record<string, string>;
  for (const k of ALLOWED) if (k in b) await q("INSERT INTO settings (key,value) VALUES ($1,$2) ON CONFLICT (key) DO UPDATE SET value=excluded.value", [k, String(b[k]).slice(0, 300)]);
  return Response.json({ ok: true });
}
