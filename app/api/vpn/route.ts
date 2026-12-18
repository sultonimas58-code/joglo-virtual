import { needActive } from "@/lib/auth";
import db from "@/lib/db";
import { enc } from "@/lib/crypto";
import { outboundInfo } from "@/lib/net";
import { fetchForUser, userProxyStatus, validateProxyUrl } from "@/lib/user-proxy";

export async function GET() {
  const { s, res } = await needActive();
  if (!s) return res!;
  const proxy = await userProxyStatus(s.uid);
  let outbound = await outboundInfo(true);
  if (proxy.enabled) {
    try {
      const r = await fetchForUser(s.uid, "https://ipinfo.io/json", { signal: AbortSignal.timeout(9000) });
      if (!r.ok) throw new Error("Proxy tidak merespons");
      const j = await r.json() as { ip?: string; country?: string; org?: string };
      outbound = { ok: true, ip: j.ip || "", country: j.country || "", org: j.org || "", viaVpn: true };
    } catch { outbound = { ok: false, ip: "", country: "", org: "", viaVpn: false }; }
  }
  return Response.json({ ...outbound, proxy });
}
export async function POST(req: Request) {
  const { s, res } = await needActive();
  if (!s) return res!;
  let body: { action?: string; proxyUrl?: string };
  try { body = await req.json(); } catch { return Response.json({ error: "Permintaan tidak valid" }, { status: 400 }); }
  if (body.action === "save") {
    let proxy: string;
    try { proxy = validateProxyUrl(String(body.proxyUrl || "")); }
    catch (e) { return Response.json({ error: (e as Error).message }, { status: 400 }); }
    db.prepare("UPDATE users SET vpn_proxy_enc=?,vpn_proxy_enabled=0 WHERE id=?").run(enc(proxy), s.uid);
    return Response.json({ ok: true, enabled: false, configured: true });
  }
  if (body.action === "clear") {
    db.prepare("UPDATE users SET vpn_proxy_enc='',vpn_proxy_enabled=0 WHERE id=?").run(s.uid);
    return Response.json({ ok: true, enabled: false, configured: false });
  }
  if (body.action === "toggle") {
    const row = db.prepare("SELECT vpn_proxy_enc FROM users WHERE id=?").get(s.uid) as { vpn_proxy_enc?: string } | undefined;
    if (!row?.vpn_proxy_enc) return Response.json({ error: "Masukkan dan simpan proxy terlebih dahulu" }, { status: 400 });
    const enabled = body.proxyUrl === "on";
    db.prepare("UPDATE users SET vpn_proxy_enabled=? WHERE id=?").run(enabled ? 1 : 0, s.uid);
    if (enabled) {
      try {
        const r = await fetchForUser(s.uid, "https://ipinfo.io/json", { signal: AbortSignal.timeout(9000) });
        if (!r.ok) throw new Error("Proxy tidak dapat digunakan");
        const j = await r.json() as { ip?: string; country?: string; org?: string };
        return Response.json({ ok: true, enabled: true, ip: j.ip || "", country: j.country || "", org: j.org || "" });
      } catch {
        db.prepare("UPDATE users SET vpn_proxy_enabled=0 WHERE id=?").run(s.uid);
        return Response.json({ error: "Proxy gagal terhubung. Periksa alamat, port, dan autentikasi." }, { status: 502 });
      }
    }
    return Response.json({ ok: true, enabled: false });
  }
  if (body.action === "test") {
    let proxy: string;
    try { proxy = validateProxyUrl(String(body.proxyUrl || "")); }
    catch (e) { return Response.json({ error: (e as Error).message }, { status: 400 }); }
    const { ProxyAgent } = await import("undici");
    const agent = new ProxyAgent(proxy);
    try {
      const r = await fetch("https://ipinfo.io/json", { dispatcher: agent, signal: AbortSignal.timeout(9000) } as RequestInit & { dispatcher: InstanceType<typeof ProxyAgent> });
      if (!r.ok) throw new Error("Proxy tidak merespons");
      return Response.json({ ok: true, outbound: await r.json() });
    } catch { return Response.json({ error: "Proxy tidak dapat dihubungi. Periksa host, port, protokol, dan kredensial." }, { status: 502 }); }
    finally { await agent.close(); }
  }
  return Response.json({ error: "Aksi tidak dikenal" }, { status: 400 });
}
