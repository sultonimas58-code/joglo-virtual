"use client";
import { useEffect, useState } from "react";

export function useVpn() {
  const [v, setV] = useState<any>(null);
  useEffect(() => { fetch("/api/vpn").then((r) => r.json()).then(setV).catch(() => {}); }, []);
  return v;
}

export function VpnBadge({ vpn }: { vpn: any }) {
  const ok = vpn?.ok;
  return (
    <span className={"tag " + (ok ? "done" : "failed")} title={vpn?.org || ""}>
      🌐 Server {ok ? `· ${vpn.country || "?"} · ${vpn.ip}` : "· offline"}
    </span>
  );
}

export function QuotaBanner({ left, quota, waLink, sites }: { left: number; quota: number; waLink: string; sites: { name: string; site: string }[] }) {
  const [closed, setClosed] = useState(false);
  const habis = left <= 0;
  if (closed) return null;
  if (!habis && left > 2) return null;
  return (
    <div className="panel" style={{ borderColor: habis ? "var(--red)" : "#ffd166" }}>
      <div className="row between" style={{ marginBottom: 6 }}>
        <b style={{ color: habis ? "var(--red)" : "#ffd166" }}>{habis ? "🔔 Kuota token habis" : `⚠️ Kuota hampir habis (sisa ${left})`}</b>
        <button className="btn sm ghost" onClick={() => setClosed(true)}>Tutup</button>
      </div>
      <div className="small">{habis
        ? `Token ${quota} generate sudah terpakai semua. Generate di JOGLO terkunci. Anda bisa login langsung ke akun AI sendiri (di bawah), atau beli token baru via WA.`
        : `Sisa ${left} dari ${quota} generate. Beli token baru sebelum habis.`}</div>
      <div className="row" style={{ marginTop: 8, flexWrap: "wrap" }}>
        {habis && sites.map((p) => <a key={p.name} className="btn sm ghost" href={p.site} target="_blank" rel="noreferrer">Masuk sendiri ke {p.name}</a>)}
        <a className="btn sm" href={waLink} target="_blank" rel="noreferrer" style={{ background: "#1f8a4c" }}>Beli token via WA</a>
      </div>
    </div>
  );
}
