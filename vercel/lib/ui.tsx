"use client";
import { useEffect, useState } from "react";

export async function api(url: string, body?: unknown, method = "POST"): Promise<any> {
  const r = await fetch(url, { method, cache: "no-store", headers: body ? { "content-type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined });
  if (r.status === 401) { window.location.href = "/login"; return {}; }
  return r.json().catch(() => ({ error: "Respons tidak valid" }));
}

export function Modal({ title, children, onClose }: { title: string; children: React.ReactNode; onClose: () => void }) {
  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal" style={{ maxHeight: "90vh", overflow: "auto" }} onClick={(e) => e.stopPropagation()}>
        <div className="title" style={{ fontSize: 18, marginBottom: 12 }}>{title}</div>
        {children}
      </div>
    </div>
  );
}

export function Toast({ msg }: { msg: string }) {
  return msg ? <div className="panel" style={{ position: "fixed", bottom: 20, left: 16, right: 16, maxWidth: 500, margin: "0 auto", textAlign: "center", zIndex: 99 }}>{msg}</div> : null;
}

export function useToast() {
  const [msg, setMsg] = useState("");
  return { msg, say: (m: string) => { setMsg(m); setTimeout(() => setMsg(""), 3000); } };
}

export function ChangePw({ onClose }: { onClose: () => void }) {
  const [c, setC] = useState(""), [n, setN] = useState(""), [msg, setMsg] = useState("");
  async function save(e: React.FormEvent) {
    e.preventDefault();
    const j = await api("/api/password", { current: c, next: n });
    setMsg(j.ok ? "Password berhasil diubah" : j.error);
  }
  return (
    <Modal title="Ubah Password" onClose={onClose}>
      <form onSubmit={save}>
        <label className="field">Password lama<input type="password" value={c} onChange={(e) => setC(e.target.value)} required /></label>
        <label className="field">Password baru<input type="password" value={n} onChange={(e) => setN(e.target.value)} required /></label>
        {msg && <div className={msg.startsWith("Password berhasil") ? "ok" : "err"}>{msg}</div>}
        <button className="btn" style={{ width: "100%" }}>Simpan</button>
      </form>
    </Modal>
  );
}

export function Brand({ title, tagline }: { title?: string; tagline?: string }) {
  return (
    <div className="brand">
      <div className="logo">🏛️</div>
      <div><div className="title">{title || "JOGLO Virtual"}</div><div className="sub">{tagline || "Token AI, Generate Gambar & Video"}</div></div>
    </div>
  );
}

export function useInfo() {
  const [info, setInfo] = useState<any>(null);
  useEffect(() => { api("/api/info", undefined, "GET").then(setInfo); }, []);
  return info;
}
