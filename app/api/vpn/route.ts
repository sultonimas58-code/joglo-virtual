import { needActive } from "@/lib/auth";
import { outboundInfo } from "@/lib/net";

export async function GET(req: Request) {
  const { res } = await needActive();
  if (res) return res;
  const force = new URL(req.url).searchParams.get("force") === "1";
  return Response.json(await outboundInfo(force));
}
