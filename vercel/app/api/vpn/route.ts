import { needActive } from "@/lib/auth";
import { outboundInfo } from "@/lib/net";
export const dynamic = "force-dynamic";
export async function GET() {
  const { res } = await needActive();
  if (res) return res;
  return Response.json(await outboundInfo());
}
