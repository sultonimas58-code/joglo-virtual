import db from "@/lib/db";
import { needActive } from "@/lib/auth";

export async function GET(_r: Request, { params }: { params: Promise<{ id: string }> }) {
  const { s, res } = await needActive();
  if (!s) return res!;
  const { id } = await params;
  const j = db.prepare("SELECT id,user_id,kind,status,progress,error FROM jobs WHERE id=?").get(id) as
    | { id: number; user_id: number; kind: string; status: string; progress: number; error: string }
    | undefined;
  if (!j || (j.user_id !== s.uid && s.role !== "admin")) return Response.json({ error: "notfound" }, { status: 404 });
  return Response.json({ id: j.id, kind: j.kind, status: j.status, progress: j.status === "done" ? 100 : j.progress, error: j.error, result: j.status === "done" ? `/api/stream/${j.id}` : "", type: j.kind === "image" ? "image/png" : "video/mp4" });
}
