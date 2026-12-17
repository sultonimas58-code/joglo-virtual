import fs from "fs";
import path from "path";
import crypto from "crypto";
import { needActive } from "@/lib/auth";
import { UPLOAD_DIR } from "@/lib/db";

export async function POST(req: Request) {
  const { s, res } = await needActive();
  if (!s) return res!;
  const form = await req.formData();
  const f = form.get("file");
  if (!(f instanceof File)) return Response.json({ error: "File tidak ditemukan" }, { status: 400 });
  if (f.size > 10 * 1024 * 1024) return Response.json({ error: "Ukuran gambar maksimal 10 MB" }, { status: 400 });
  const mime = f.type || "image/jpeg";
  if (!/^image\/(png|jpe?g|webp)$/.test(mime)) return Response.json({ error: "Format: JPG, PNG, atau WEBP" }, { status: 400 });
  const ext = mime.includes("png") ? ".png" : mime.includes("webp") ? ".webp" : ".jpg";
  const name = `u${s.uid}-${crypto.randomBytes(8).toString("hex")}${ext}`;
  fs.writeFileSync(path.join(UPLOAD_DIR, name), Buffer.from(await f.arrayBuffer()));
  return Response.json({ ok: true, file: name });
}
