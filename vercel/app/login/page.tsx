"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Brand, useInfo } from "@/lib/ui";

export default function LoginPage() {
  const router = useRouter();
  const info = useInfo();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [u, setU] = useState(""), [email, setEmail] = useState(""), [p, setP] = useState(""), [p2, setP2] = useState(""), [code, setCode] = useState("");
  const [msg, setMsg] = useState(""), [err, setErr] = useState(""), [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);
  const wa = info?.settings?.wa_number;
  const tg = info?.settings?.tg_username;
  const msgCode = (code: string) => `Halo admin, tolong aktifkan akun JOGLO Virtual saya.\nEmail: ${u || email}\nKode token: ${code}`;
  const waCode = (code: string) => wa ? `https://wa.me/${String(wa).replace(/[^0-9]/g, "")}?text=${encodeURIComponent(msgCode(code))}` : "";
  const tgCode = (code: string) => tg ? `https://t.me/${String(tg).replace(/^@/, "")}?text=${encodeURIComponent(msgCode(code))}` : "";
  const waLink = wa ? `https://wa.me/${String(wa).replace(/[^0-9]/g, "")}?text=${encodeURIComponent(info.settings.wa_message || "Halo admin, saya mau beli token JOGLO Virtual")}` : "";

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setErr(""); setMsg(""); setBusy(true);
    try {
      if (mode === "register") {
        if (p !== p2) { setErr("Password tidak sama"); return; }
        const r = await fetch("/api/register", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ username: mode === "register" ? email : u, password: p, code }) });
        const j = await r.json();
        if (!r.ok) setErr(j.error);
        else if (j.active) { const l = await fetch("/api/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ username: u, password: p }) }); if (l.ok) router.push("/"); else setErr("Daftar berhasil, silakan masuk."); }
        else { setToken(j.token); setMsg(j.message); setMode("login"); setP(""); setP2(""); }
      } else {
        const r = await fetch("/api/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ username: email, password: p }) });
        const j = await r.json();
        if (!r.ok) setErr(j.error);
        else router.push(j.role === "admin" ? "/admin" : "/");
      }
    } finally { setBusy(false); }
  }

  return (
    <div className="wrap" style={{ maxWidth: 430, paddingTop: 50 }}>
      <div style={{ display: "flex", justifyContent: "center", marginBottom: 26 }}><Brand title={info?.settings?.title} tagline={info?.settings?.tagline} /></div>
      <div className="tabs">
        <button className={mode === "login" ? "on" : ""} onClick={() => setMode("login")}>Masuk</button>
        <button className={mode === "register" ? "on" : ""} onClick={() => setMode("register")}>Daftar</button>
      </div>
      <form className="panel" onSubmit={submit}>
        <label className="field">{mode === "register" ? "Email" : "Email / kode admin"}<input type={mode === "register" ? "email" : "text"} value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" placeholder="nama@email.com" required /></label>
        <label className="field">Password<input type="password" value={p} onChange={(e) => setP(e.target.value)} autoComplete={mode === "register" ? "new-password" : "current-password"} required /></label>
        {mode === "register" && <>
          <label className="field">Ulangi Password<input type="password" value={p2} onChange={(e) => setP2(e.target.value)} required /></label>
          <label className="field">Token (opsional, dari admin)<input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="JG-XXXXX-XXXXX" autoCapitalize="characters" /></label>
        </>}
        {err && <div className="err">{err}</div>}
        {msg && <div className="ok">{msg}</div>}
        {token && (
          <div className="cred">
            <div style={{ flex: 1 }}><div className="sub">Token khusus Anda</div><code>{token}</code></div>
            <button type="button" className="btn sm" onClick={() => navigator.clipboard.writeText(token)}>Salin</button>
          </div>
        )}
        {token && waCode(token) && <a className="walink" href={waCode(token)} target="_blank" rel="noreferrer">💬 Kirim kode ke WhatsApp admin</a>}
        {token && tgCode(token) && <a className="walink" style={{ background: "#229ed9" }} href={tgCode(token)} target="_blank" rel="noreferrer">✈️ Kirim kode ke Telegram admin</a>}
        <button className="btn" style={{ width: "100%" }} disabled={busy}>{mode === "register" ? "Daftar" : "Masuk"}</button>
      </form>
      {mode === "register" && <p className="sub" style={{ textAlign: "center" }}>Tanpa kode: sistem membuat token khusus, aktif setelah Anda kirim kodenya ke admin. Dengan kode dari admin: langsung aktif.</p>}
      {waLink && <a className="walink" href={waLink} target="_blank" rel="noreferrer">💬 Beli token via WhatsApp</a>}
    </div>
  );
}
