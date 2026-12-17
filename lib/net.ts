import { ProxyAgent, setGlobalDispatcher } from "undici";

/**
 * VPN tertanam (dua mode, bisa dipakai bersamaan):
 * 1) WireGuard/OpenVPN: container aplikasi berjalan di jaringan container VPN (gluetun, lihat docker-compose.yml),
 *    sehingga SEMUA koneksi keluar (termasuk ke server AI user) lewat VPN. Diuji lewat /api/vpn.
 * 2) Proxy opsional: VPN_PROXY_URL=socks5://user:pass@host:1080 atau http://host:3128
 */
const proxyUrl = process.env.VPN_PROXY_URL || "";
let applied = false;
export function applyProxy() {
  if (applied || !proxyUrl) return;
  applied = true;
  setGlobalDispatcher(new ProxyAgent(proxyUrl));
  console.log("[joglo] outbound via proxy", proxyUrl.replace(/\/\/[^@/]*@/, "//***@"));
}

export type Outbound = { ok: boolean; ip: string; country: string; org: string; viaVpn: boolean };
let cached: { at: number; v: Outbound } | null = null;
export async function outboundInfo(force = false): Promise<Outbound> {
  if (!force && cached && Date.now() - cached.at < 60_000) return cached.v;
  let v: Outbound = { ok: false, ip: "", country: "", org: "", viaVpn: false };
  try {
    const r = await fetch("https://ipinfo.io/json", { signal: AbortSignal.timeout(7000) });
    const j = (await r.json()) as { ip?: string; country?: string; org?: string };
    v = { ok: true, ip: j.ip || "", country: j.country || "", org: j.org || "", viaVpn: !!proxyUrl || !!process.env.VPN_MARKER };
  } catch { /* tidak bisa dihubungi */ }
  cached = { at: Date.now(), v };
  return v;
}
