"use client";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { api, Brand, ChangePw, Modal, Toast, useInfo, useToast } from "@/lib/ui";
import { QuotaBanner } from "@/lib/notify";
import { VpnManager } from "@/lib/vpn-manager";

export default function Home() {
  const router = useRouter();
  const info = useInfo();
  const [d, setD] = useState<any>(null);
  const [form, setForm] = useState(false);
  const [pw, setPw] = useState(false);
  const [openAcc, setOpenAcc] = useState<any>(null);
  const [edit, setEdit] = useState<any>(null);
  const { msg, say } = useToast();
  const load = useCallback(async () => setD(await api("/api/ai-accounts", undefined, "GET")), []);
  useEffect(() => { load(); }, [load]);
  if (!info || !d) return <div className="empty">Memuat...</div>;
  const P = (k: string) => info.providers.find((p: any) => p.key === k);
  const full = d.accounts.length >= d.max;

  return (
    <div className="wrap">
      <div className="row between">
        <Brand title={info.settings.title} tagline={info.settings.tagline} />
        <button className="iconbtn" title="Ubah password" onClick={() => setPw(true)}>🔑</button>
      </div>
      <div className="row between" style={{ marginTop: 10 }}>
        <span className="sub">Halo, <b style={{ color: "var(--text)" }}>{info.user.username}</b>{info.user.role === "admin" && " · admin"}</span>
        <div className="row">
          {info.user.role === "admin" && <button className="btn sm ghost" onClick={() => router.push("/admin")}>Panel Admin</button>}
          <button className="btn sm red" onClick={async () => { await api("/api/logout"); router.push("/login"); }}>Keluar</button>
        </div>
      </div>

      <VpnManager />
      {d.token && info.settings.wa_number && <QuotaBanner left={d.token.left} quota={d.token.quota} waLink={`https://wa.me/${String(info.settings.wa_number).replace(/[^0-9]/g, "")}?text=${encodeURIComponent("Halo admin, saya mau beli token lagi. Username: " + info.user.username)}`} sites={info.providers.map((p: any) => ({ name: p.name, site: p.site }))} />}
      {d.token && (
        <div className="panel" style={{ marginTop: 14 }}>
          <div className="row between">
            <div><div className="sub">Token Anda</div><b style={{ fontSize: 18 }}>{d.token.code}</b></div>
            <div style={{ textAlign: "right" }}><div className="sub">Sisa kuota</div><b style={{ fontSize: 22, color: "var(--teal)" }}>{d.token.left}</b></div>
          </div>
          <div className="prog" style={{ marginTop: 10 }}><i style={{ width: `${d.token.quota ? Math.round(((d.token.quota - d.token.left) / d.token.quota) * 100) : 0}%` }} /></div>
          <div className="small" style={{ marginTop: 6 }}>Terpakai {d.token.used} dari {d.token.quota} generate</div>
          {info.settings.wa_number && <a className="walink" href={`https://wa.me/${String(info.settings.wa_number).replace(/[^0-9]/g, "")}?text=${encodeURIComponent("Halo admin, saya mau beli token lagi. Username: " + info.user.username)}`} target="_blank" rel="noreferrer">💬 Beli token lagi via WhatsApp</a>}
        </div>
      )}

      <div className="row between" style={{ margin: "22px 2px 10px" }}>
        <div className="title" style={{ fontSize: 18 }}>Akun AI Saya <span className="sub">({d.accounts.length}/{d.max})</span></div>
        {!full && <button className="btn sm" onClick={() => setForm(true)}>+ Tambah</button>}
      </div>

      {d.accounts.length === 0 && <div className="panel empty">Belum ada akun AI. Tambahkan akun milik Anda (maks. {d.max}).</div>}
      {d.accounts.map((a: any) => {
        const p = P(a.provider);
        return (
          <div className="cardb" key={a.id}>
            <div className="row" style={{ marginBottom: 10 }}>
              <span className="badge" style={{ background: p.color }}>{p.name[0]}</span>
              <div style={{ flex: 1 }}><b>{a.label}</b><div className="small">{p.name} · {a.username || "tanpa username"} · key {a.keyMask}</div></div>
            </div>
            <div className="row">
              <button className="buka" onClick={() => router.push(`/generate?a=${a.id}`)}>GENERATE</button>
              <button className="btn sm ghost" onClick={() => setOpenAcc(a)}>Buka</button>
              <button className="btn sm ghost" onClick={() => setEdit(a)}>Edit</button>
              <button className="btn sm red" onClick={async () => { if (confirm("Hapus akun ini?")) { await api(`/api/ai-accounts/${a.id}`, undefined, "DELETE"); load(); } }}>Hapus</button>
            </div>
          </div>
        );
      })}

      {(form || d.accounts.length === 0) && <AccForm providers={info.providers} onDone={(first: boolean) => { setForm(false); if (first) router.push("/generate"); load(); }} />}

      {openAcc && <OpenAcc acc={openAcc} provider={P(openAcc.provider)} onClose={() => setOpenAcc(null)} />}
      {edit && <EditAcc acc={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); say("Disimpan"); load(); }} />}
      <div className="panel" style={{ marginTop: 20, textAlign: "center" }}><b>Tentang Aplikasi</b><div className="small" style={{ marginTop: 6 }}>JOGLO Virtual · Versi 1.0.0</div></div>
      {pw && <ChangePw onClose={() => setPw(false)} />}
      <Toast msg={msg} />
    </div>
  );
}

function AccForm({ providers, onDone }: { providers: any[]; onDone: (first: boolean) => void }) {
  const [f, setF] = useState({ provider: providers[0].key, label: "", username: "", password: "", api_key: "" });
  const [err, setErr] = useState("");
  const p = providers.find((x) => x.key === f.provider);
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  return (
    <form className="panel" style={{ marginTop: 14 }} onSubmit={async (e) => { e.preventDefault(); const j = await api("/api/ai-accounts", f); if (j.error) setErr(j.error); else { setErr(""); onDone(j.first); } }}>
      <b>Tambah akun AI (milik Anda sendiri)</b>
      <label className="field">Layanan<select value={f.provider} onChange={set("provider")}>{providers.map((x) => <option key={x.key} value={x.key}>{x.name}</option>)}</select></label>
      <label className="field">Nama tampil (mis. "Akun Utama")<input value={f.label} onChange={set("label")} required /></label>
      {p?.login && <>
        <label className="field">Username / email akun {p.name}<input value={f.username} onChange={set("username")} autoComplete="off" required /></label>
        <label className="field">Password akun {p.name}<input type="password" value={f.password} onChange={set("password")} autoComplete="off" required /></label>
      </>}
      <label className="field">Kunci API {p?.name} (wajib untuk generate){!p?.login && " — cukup ini saja"}<input value={f.api_key} onChange={set("api_key")} autoComplete="off" required /></label>
      <p className="small" style={{ marginTop: -4 }}>{p?.note}</p>
      <a href={p?.keyUrl} target="_blank" rel="noreferrer" className="small">Ambil kunci API di {p?.keyUrl}</a>
      {err && <div className="err">{err}</div>}
      <button className="btn" style={{ width: "100%", marginTop: 8 }}>Simpan akun</button>
    </form>
  );
}

function OpenAcc({ acc, provider, onClose }: { acc: any; provider: any; onClose: () => void }) {
  const [c, setC] = useState<any>(null);
  const [show, setShow] = useState(false);
  useEffect(() => { api(`/api/ai-accounts/${acc.id}`, { action: "open" }).then(setC); }, [acc.id]);
  return (
    <Modal title={acc.label} onClose={onClose}>
      <div className="sub" style={{ marginBottom: 10 }}>{provider.name}</div>
      <div className="cred"><span className="sub">Username</span><code>{c?.username || "—"}</code>{c?.username && <button className="btn sm" onClick={() => navigator.clipboard.writeText(c.username)}>Salin</button>}</div>
      <div className="cred"><span className="sub">Password</span><code>{c?.password ? (show ? c.password : "••••••••") : "—"}</code>
        {c?.password && <><button className="btn sm ghost" onClick={() => setShow(!show)}>{show ? "Sembunyi" : "Lihat"}</button><button className="btn sm" onClick={() => navigator.clipboard.writeText(c.password)}>Salin</button></>}</div>
      <div className="row" style={{ marginTop: 12 }}>
        <button className="btn grow" onClick={() => window.open(provider.site, "_blank")}>Buka {provider.name}</button>
        <button className="btn ghost" onClick={onClose}>Tutup</button>
      </div>
    </Modal>
  );
}

function EditAcc({ acc, onClose, onSaved }: { acc: any; onClose: () => void; onSaved: () => void }) {
  const [label, setLabel] = useState(acc.label), [key, setKey] = useState(""), [err, setErr] = useState("");
  return (
    <Modal title="Edit akun" onClose={onClose}>
      <label className="field">Nama tampil<input value={label} onChange={(e) => setLabel(e.target.value)} /></label>
      <label className="field">Kunci API baru (kosongkan jika tetap)<input value={key} onChange={(e) => setKey(e.target.value)} autoComplete="off" placeholder={acc.keyMask} /></label>
      {err && <div className="err">{err}</div>}
      <button className="btn" style={{ width: "100%" }} onClick={async () => { const j = await api(`/api/ai-accounts/${acc.id}`, { action: "update", label, api_key: key }); if (j.error) setErr(j.error); else onSaved(); }}>Simpan</button>
    </Modal>
  );
}
