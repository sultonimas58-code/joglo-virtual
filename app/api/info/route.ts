import db from "@/lib/db";
import { getSession } from "@/lib/auth";
import { PROVIDERS } from "@/lib/providers";

export async function GET() {
  const settings: Record<string, string> = {};
  (db.prepare("SELECT * FROM settings").all() as { key: string; value: string }[]).forEach((r) => (settings[r.key] = r.value));
  const s = await getSession();
  return Response.json({ settings, providers: PROVIDERS, user: s ? { username: s.username, role: s.role } : null });
}
