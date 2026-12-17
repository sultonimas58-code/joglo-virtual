import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { q, ready } from "./db";

const secret = new TextEncoder().encode(process.env.SESSION_SECRET || "ganti-secret-ini-di-env-xxxxxxxxxxxxxxxx");
export type Session = { uid: number; username: string; role: string };

export async function createSession(s: Session) {
  const token = await new SignJWT({ ...s }).setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime("7d").sign(secret);
  (await cookies()).set("jg_session", token, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 * 7 });
}
export async function destroySession() { (await cookies()).delete("jg_session"); }
export async function getSession(): Promise<Session | null> {
  await ready();
  const t = (await cookies()).get("jg_session")?.value;
  if (!t) return null;
  try {
    const { payload } = await jwtVerify(t, secret);
    const u = (await q("SELECT id,username,role,status FROM users WHERE id=$1", [payload.uid])) as { id: number; username: string; role: string; status: string } | undefined;
    if (!u || u.status !== "active") return null;
    return { uid: u.id, username: u.username, role: u.role };
  } catch { return null; }
}
export const deny = (status = 401, error = "unauth") => Response.json({ error }, { status });
export async function needActive() {
  const s = await getSession();
  return s ? { s, res: null as Response | null } : { s: null, res: deny() };
}
export async function needAdmin() {
  const s = await getSession();
  if (!s) return { s: null, res: deny() };
  if (s.role !== "admin") return { s, res: deny(403, "forbidden") };
  return { s, res: null as Response | null };
}
export type Token = { id: number; code: string; quota: number; used: number; status: string; buyer_note: string };
export async function userToken(userId: number): Promise<Token | null> {
  return ((await q("SELECT * FROM tokens WHERE user_id=$1 AND status='active' ORDER BY id DESC LIMIT 1", [userId])) as Token) || null;
}
