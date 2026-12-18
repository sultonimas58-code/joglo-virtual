"use client";
import { useEffect, useState } from "react";
export function VpnManager() {
  const [proxyUrl, setProxyUrl] = useState("");
  const [state, setState] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function refresh() { try { const r = await fetch("/api/vpn"); setState(await r.json()); } catch { setMessage("Tidak dapat memuat status VPN"); } }
  useEffect(() => { refresh(); }, []);
  async function action(action: string, extra: Record<string, unknown> = {}) {
    setBusy(true); setMessage("");
    try {
      const r = await fetch("/api/vpn", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action, ...extra }) });
      const j = await r.json();
      if (!r.ok) setMessage(j.error || "Operasi gagal");
      else setMessage(action === "test" ? "Proxy berhasil diuji" : "Pengaturan diperbarui");
      await refresh();
    } catch { setMessage("Koneksi ke server gagal"); }
    finally { setBusy(false); }
  }
  const enabled = !!state?.proxy?.enabled;
  return <section className="panel" style={{ marginTop: 16, borderColor: enabled ? "#c9a45c" : "var(--line)" }}>
    <div className="row between"><div><b style={{ color: "#e7c477" }}>JOGLO VPN</b><div className="small">Proxy pribadi untuk akun ini</div></div><span className={"tag " + (enabled ? "done" : "failed")}>{enabled ? "AKTIF" : "NONAKTIF"}</span></div>
    <div className="row between" style={{ marginTop: 12 }}><div><div className="small">IP keluar</div><b>{state?.ip || "—"}</b><div className="small">{state?.country || "Belum terhubung"} {state?.org ? "· " + state.org : ""}</div></div>
      <button className="btn sm" disabled={busy || !state?.proxy?.configured} onClick={() => action("toggle", { proxyUrl: enabled ? "off" : "on" })}>{busy ? "Memproses..." : enabled ? "VPN OFF" : "VPN ON"}</button></div>
    <label className="field" style={{ marginTop: 14 }}>Proxy VPN pribadi<input className="search" type="password" value={proxyUrl} onChange={e => setProxyUrl(e.target.value)} placeholder="http://user:password@host:port" autoComplete="off" /></label>
    <div className="small" style={{ marginTop: -6 }}>Mendukung proxy HTTP dan HTTPS. SOCKS5 belum didukung pada versi ini. Kredensial disimpan terenkripsi dan tidak ditampilkan kembali.</div>
    <div className="row" style={{ flexWrap: "wrap", marginTop: 10 }}>
      <button className="btn sm ghost" disabled={busy || !proxyUrl.trim()} onClick={() => action("test", { proxyUrl })}>Uji proxy</button>
      <button className="btn sm" disabled={busy || !proxyUrl.trim()} onClick={() => action("save", { proxyUrl })}>Simpan proxy</button>
      {state?.proxy?.configured && <button className="btn sm red" disabled={busy} onClick={() => action("clear")}>Hapus proxy</button>}
    </div>
    {message && <div className="small" style={{ marginTop: 10 }}>{message}</div>}
    <div className="small" style={{ marginTop: 10 }}>Proxy pribadi hanya mengatur permintaan generate dan pengambilan hasil akun ini. Saat OFF, aplikasi kembali memakai jalur jaringan server JOGLO.</div>
  </section>;
}
