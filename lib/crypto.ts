import crypto from "crypto";
const key = crypto.createHash("sha256").update(process.env.ENC_KEY || "ganti-ENC_KEY-32-karakter-acak-abcdef").digest();
export function enc(plain: string): string {
  if (!plain) return "";
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv("aes-256-gcm", key, iv);
  const out = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return [iv.toString("base64"), c.getAuthTag().toString("base64"), out.toString("base64")].join(":");
}
export function dec(s: string): string {
  if (!s) return "";
  try {
    const [iv, tag, data] = s.split(":").map((x) => Buffer.from(x, "base64"));
    const d = crypto.createDecipheriv("aes-256-gcm", key, iv);
    d.setAuthTag(tag);
    return Buffer.concat([d.update(data), d.final()]).toString("utf8");
  } catch { return ""; }
}
