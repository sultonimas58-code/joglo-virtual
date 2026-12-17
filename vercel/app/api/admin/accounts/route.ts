import { qa, ready } from "@/lib/db";
import { needAdmin } from "@/lib/auth";
export async function GET(req: Request) {
  await ready();
  const { res } = await needAdmin();
  if (res) return res;
  const what = new URL(req.url).searchParams.get("what");
  if (what === "jobs") {
    const jobs = await qa("SELECT j.id, j.provider, j.kind, j.status, j.ratio, j.duration, j.progress, j.error, j.prompt, j.created_at, u.username FROM jobs j LEFT JOIN users u ON u.id=j.user_id ORDER BY j.id DESC LIMIT 200");
    return Response.json({ jobs });
  }
  const accounts = (await qa("SELECT a.id, a.provider, a.label, a.api_key_enc, a.created_at, u.username FROM ai_accounts a JOIN users u ON u.id=a.user_id ORDER BY a.id DESC")) as { username: string; api_key_enc: string }[];
  return Response.json({ accounts: accounts.map((a) => ({ ...a, api_key_enc: undefined, username: a.username, hasKey: !!a.api_key_enc })) });
}
