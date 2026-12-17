import { qa, ready } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { PROVIDERS } from "@/lib/providers";
export async function GET() {
  await ready();
  const settings: Record<string, string> = {};
  ((await qa("SELECT * FROM settings")) as { key: string; value: string }[]).forEach((r) => (settings[r.key] = r.value));
  const s = await getSession();
  return Response.json({ settings, providers: PROVIDERS, user: s ? { username: s.username, role: s.role } : null });
}
