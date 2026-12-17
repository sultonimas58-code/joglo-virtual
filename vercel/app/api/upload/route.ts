import { needActive } from "@/lib/auth";
/** Versi Vercel: gambar karakter dikirim sebagai data URL (maks 3 MB, batas request Vercel 4,5 MB). */
export async function POST(req: Request) {
  const { s, res } = await needActive();
  if (!s) return res!;
  const form = await req.formData();
  const f = form.get("file");
  if (!(f instanceof File)) return Response.json({ error: "File tidak ditemukan" }, { status: 400 });
  if (f.size > 3 * 1024 * 1024) return Response.json({ error: "Ukuran gambar maksimal 3 MB (versi Vercel)" }, { status: 400 });
  const mime = f.type || "image/jpeg";
  if (!/^image\/(png|jpe?g|webp)$/.test(mime)) return Response.json({ error: "Format: JPG, PNG, atau WEBP" }, { status: 400 });
  const b64 = Buffer.from(await f.arrayBuffer()).toString("base64");
  return Response.json({ ok: true, file: `data:${mime};base64,${b64}` });
}
