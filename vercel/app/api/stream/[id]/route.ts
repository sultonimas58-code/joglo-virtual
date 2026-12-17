import { q } from "@/lib/db";
import { needActive } from "@/lib/auth";
import { dec } from "@/lib/crypto";
export const maxDuration = 26;
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { s, res } = await needActive();
  if (!s) return res!;
  const { id } = await params;
  const j = (await q("SELECT j.*, a.api_key_enc FROM jobs j LEFT JOIN ai_accounts a ON a.id=j.ai_account_id WHERE j.id=$1", [id])) as
    | { user_id: number; kind: string; status: string; stream_kind: string; stream_ref: string; result_b64: string; api_key_enc: string } | undefined;
  if (!j || (j.user_id !== s.uid && s.role !== "admin") || j.status !== "done") return new Response("Tidak ditemukan", { status: 404 });
  if (j.stream_kind === "inline" || j.kind === "image") {
    return new Response(Buffer.from(j.result_b64, "base64"), { headers: { "content-type": "image/png", "cache-control": "private, max-age=3600" } });
  }
  let url = "";
  const key = dec(j.api_key_enc || "");
  if (j.stream_kind === "muse") url = `${process.env.MUSE_BASE || "https://api.meta.ai/v1"}/videos/${encodeURIComponent(j.stream_ref)}/content`;
  else if (j.stream_kind === "manus") url = j.stream_ref;
  if (!url) return new Response("Tidak ditemukan", { status: 404 });
  const headers: Record<string, string> = {};
  if (j.stream_kind !== "manus") headers.authorization = `Bearer ${key}`;
  const range = req.headers.get("range");
  if (range) headers.range = range;
  const up = await fetch(url, { headers, signal: AbortSignal.timeout(55_000) });
  if (!up.ok && up.status !== 206) return new Response("Sumber video tidak tersedia (mungkin sudah kedaluwarsa di server AI)", { status: 502 });
  const h = new Headers();
  for (const k of ["content-type", "content-length", "content-range", "accept-ranges"]) { const v = up.headers.get(k); if (v) h.set(k, v); }
  if (!h.has("content-type")) h.set("content-type", "video/mp4");
  h.set("cache-control", "private, max-age=600");
  return new Response(up.body, { status: up.status, headers: h });
}
