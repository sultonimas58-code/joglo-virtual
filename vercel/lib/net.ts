/** Versi Vercel: tidak ada VPN (serverless). Hanya info koneksi keluar. */
export type Outbound = { ok: boolean; ip: string; country: string; org: string; viaVpn: boolean };
let cached: { at: number; v: Outbound } | null = null;
export async function outboundInfo(force = false): Promise<Outbound> {
  if (!force && cached && Date.now() - cached.at < 60_000) return cached.v;
  let v: Outbound = { ok: false, ip: "", country: "", org: "", viaVpn: false };
  try {
    const r = await fetch("https://ipinfo.io/json", { signal: AbortSignal.timeout(7000) });
    const j = (await r.json()) as { ip?: string; country?: string; org?: string };
    v = { ok: true, ip: j.ip || "", country: j.country || "", org: j.org || "", viaVpn: false };
  } catch { /* tidak bisa dihubungi */ }
  cached = { at: Date.now(), v };
  return v;
}
