import { ProxyAgent } from "undici";
import db from "./db";
import { dec } from "./crypto";

const agents = new Map<string, ProxyAgent>();
export function validateProxyUrl(raw: string): string {
  const value = raw.trim();
  if (value.length > 1000) throw new Error("Alamat proxy terlalu panjang");
  let u: URL;
  try { u = new URL(value); } catch { throw new Error("Format tidak valid. Gunakan http://, https://, socks5:// atau socks5h://"); }
  if (!["http:", "https:", "socks5:", "socks5h:"].includes(u.protocol)) throw new Error("Protokol proxy tidak didukung");
  if (!u.hostname || !u.port) throw new Error("Proxy harus menyertakan host dan port");
  const host = u.hostname.toLowerCase();
  if (["localhost", "127.0.0.1", "::1", "0.0.0.0"].includes(host) || host.endsWith(".local")) throw new Error("Host proxy lokal tidak diizinkan");
  if (/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.)/.test(host)) throw new Error("Alamat IP privat tidak diizinkan");
  return u.toString();
}
function proxyForUser(userId: number): ProxyAgent | undefined {
  const row = db.prepare("SELECT vpn_proxy_enc,vpn_proxy_enabled FROM users WHERE id=?").get(userId) as { vpn_proxy_enc?: string; vpn_proxy_enabled?: number } | undefined;
  if (!row?.vpn_proxy_enabled || !row.vpn_proxy_enc) return undefined;
  const raw = dec(row.vpn_proxy_enc);
  if (!raw) return undefined;
  let agent = agents.get(raw);
  if (!agent) { agent = new ProxyAgent(raw); agents.set(raw, agent); }
  return agent;
}
export async function fetchForUser(userId: number, input: string | URL, init: RequestInit = {}): Promise<Response> {
  const dispatcher = proxyForUser(userId);
  if (!dispatcher) return fetch(input, init);
  return fetch(input, { ...init, dispatcher } as RequestInit & { dispatcher: ProxyAgent });
}
export async function userProxyStatus(userId: number) {
  const row = db.prepare("SELECT vpn_proxy_enabled,vpn_proxy_enc FROM users WHERE id=?").get(userId) as { vpn_proxy_enabled?: number; vpn_proxy_enc?: string } | undefined;
  return { enabled: !!row?.vpn_proxy_enabled && !!row?.vpn_proxy_enc, configured: !!row?.vpn_proxy_enc };
}
