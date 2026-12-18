"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { api, Brand, Toast, useToast } from "@/lib/ui";

const TABS = [["pengguna", "Pengguna"], ["token", "Token"], ["akun", "Akun AI User"], ["jobs", "Generate"], ["pengaturan", "Pengaturan"]] as const;

export default function AdminPage() {
  const router = useRouter();
  const { msg, say } = useToast();
  const [tab, setTab] = useState<string>("token");
  const [users, setUsers] = useState<any[]>([]);
  const [tok, setTok] = useState<any>({ tokens: [], sum: {} });
  const [accs, setAccs] = useState<any[]>([]);
  const [jobs, setJobs] = useState<any[]>([]);
  const [st, setSt] = useState<any>({});
  const [showTok, setShowTok] = useState<string | null>(null);

  const load = useCallback(async () => {
    const u = await api("/api/admin/users", undefined, "GET"); if (u.error) { router.push(u.error === "forbidden" ? "/" : "/login"); return; }
    setUsers(u.users || []);
    if (tab === "token") setTok(await api("/api/admin/tokens", undefined, "GET"));
    if (tab === "akun") setAccs((await api("/api/admin/accounts", undefined, "GET")).accounts || []);
    if (tab === "jobs") setJobs((await api("/api/admin/accounts?what=jobs", undefined, "GET")).jobs || []);
    if (tab === "pengaturan") setSt((await api("/api/admin/settings", undefined, "GET")).settings || {});
  }, [tab, router]);
  useEffect(() => { load(); }, [load]);

  async function act(id: number, action: string) {
    if ((action === "delete" || action === "block") && !confirm("Yakin?")) return;
    if (action === "resetpw") { const pw = prompt("Password baru (min 6 karakter):"); if (!pw) return; const r = await api("/api/admin/users", { id, action, password: pw }); say(r.error || "Password direset"); load(); return; }
    const r = await api("/api/admin/users", { id, action }); say(r.error || "Berhasil"); load();
  }

  return (
    <div className="wrap" style={{ maxWidth: 980 }}>
      <div className="row between">
        <Brand title="Panel Admin" tagline="JOGLO Virtual" />
        <div className="row"><Link className="btn ghost sm" href="/">Dashboard</Link><button className="btn red sm" onClick={async () => { await api("/api/logout"); router.push("/login"); }}>Keluar</button></div>
      </div>
      <div className="topnav">{TABS.map(([k, l]) => <button key={k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}>{l}</button>)}</div>

      {tab === "token" && <Tokens tok={tok} reload={load} say={say} showTok={showTok} setShowTok={setShowTok} />}

      {tab === "pengguna" && <>
        <NewUser reload={load} say={say} />
        <div className="panel list">
          {users.map((u) => (
            <div className="item" key={u.id} style={{ flexWrap: "wrap" }}>
              <div style={{ minWidth: 190 }}><b>{u.username}</b> {u.role === "admin" && <span className="sub">(admin)</span>}
                <div className="small">{u.code ? `Token ${u.code} · ${u.used ?? 0}/${u.quota ?? 0}` : "tanpa token"} · {u.accounts} akun · {u.jobs} generate</div></div>
              <span className={"pill " + (u.status === "active" ? "active" : u.status === "pending" ? "pending" : "rejected")}>{u.status}</span>
              <div className="row" style={{ marginLeft: "auto", flexWrap: "wrap" }}>
                {u.status !== "active" && <button className="btn sm" onClick={() => act(u.id, "approve")}>Setujui & aktifkan token</button>}
                {u.status === "active" && <button className="btn sm ghost" onClick={() => act(u.id, "block")}>Blokir</button>}
                <button className="btn sm ghost" onClick={() => act(u.id, "resetpw")}>Reset password</button>
                <button className="btn sm ghost" onClick={() => api("/api/admin/users", { id: u.id, action: "role", role: u.role === "admin" ? "user" : "admin" }).then(load)}>{u.role === "admin" ? "Jadikan user" : "Jadikan admin"}</button>
                <button className="btn sm red" onClick={() => act(u.id, "delete")}>Hapus</button>
              </div>
            </div>
          ))}
        </div>
      </>}

      {tab === "akun" && <div className="panel list">
        {accs.length === 0 && <div className="empty">Belum ada akun AI dari user.</div>}
        {accs.map((a) => <div className="item" key={a.id}><span className="tag">{a.provider}</span><b>{a.label}</b><span className="sub">oleh {a.username} · kunci API {a.hasKey ? "terisi" : "belum"}</span></div>)}
      </div>}

      {tab === "jobs" && <div className="panel list">
        {jobs.map((j) => <div className="item" key={j.id}><span className="tag">{j.provider}/{j.kind === "image" ? "img" : j.duration + "s"}</span><span style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{j.prompt}</span><span className="sub">{j.username}</span><span className={"tag " + j.status}>{j.status === "failed" ? "gagal" : j.status}</span></div>)}
      </div>}

      {tab === "pengaturan" && <Settings st={st} setSt={setSt} onSaved={() => say("Pengaturan disimpan")} />}
      <Toast msg={msg} />
    </div>
  );
}

function Tokens({ tok, reload, say, showTok, setShowTok }: any) {
  const [count, setCount] = useState(10), [quota, setQuota] = useState(10), [note, setNote] = useState("");
  const [made, setMade] = useState<string[]>([]);
  const [filter, setFilter] = useState<"ready" | "used" | "pending">("ready");
  const list = (tok.tokens || []).filter((t: any) => (filter === "ready" ? !t.user_id && t.status === "active" : filter === "used" ? !!t.user_id : t.status === "pending"));
  return <>
    <form className="panel" onSubmit={async (e) => { e.preventDefault(); const r = await api("/api/admin/tokens", { action: "generate", count, quota, note }); if (r.made) { setMade(r.made); say(`${r.made.length} token dibuat`); reload(); } }}>
      <b>Buat token manual (untuk dijual via WA)</b>
      <div className="row" style={{ marginTop: 10, flexWrap: "wrap" }}>
        <label className="field">Jumlah<input value={count} onChange={(e) => setCount(+e.target.value)} inputMode="numeric" style={{ width: 90 }} /></label>
        <label className="field">Kuota generate/token<input value={quota} onChange={(e) => setQuota(+e.target.value)} inputMode="numeric" style={{ width: 110 }} /></label>
        <label className="field grow">Catatan pembeli (opsional)<input value={note} onChange={(e) => setNote(e.target.value)} placeholder="mis. WA 08xx" /></label>
        <button className="btn" style={{ alignSelf: "center" }}>Buat</button>
      </div>
      {made.length > 0 && <div className="cred" style={{ marginTop: 10 }}><div style={{ flex: 1 }}><div className="sub">Token baru</div><code style={{ fontSize: 13 }}>{made.join(", ")}</code></div>
        <button type="button" className="btn sm" onClick={() => { navigator.clipboard.writeText(made.join("\n")); }}>Salin semua</button></div>}
    </form>
    <div className="grid" style={{ marginBottom: 14 }}>
      {[["Siap jual", tok.sum?.ready], ["Terikat user", (tok.sum?.total || 0) - (tok.sum?.ready || 0) - (tok.sum?.waiting || 0)], ["Menunggu aktivasi", tok.sum?.waiting]].map(([l, v]) => <div className="card" key={String(l)}><div className="sub">{l}</div><div className="title">{v ?? 0}</div></div>)}
    </div>
    <div className="topnav">{([["ready", "Siap jual"], ["used", "Terikat user"], ["pending", "Menunggu"]] as const).map(([k, l]) => <button key={k} className={filter === k ? "on" : ""} onClick={() => setFilter(k)}>{l}</button>)}</div>
    <div className="panel list">
      {list.length === 0 && <div className="empty">Kosong.</div>}
      {list.map((t: any) => (
        <div className="item" key={t.id} style={{ flexWrap: "wrap" }}>
          <code style={{ minWidth: 160 }}>{showTok === t.code ? t.code : t.code.slice(0, 6) + "•••••"}</code>
          <button className="btn sm ghost" onClick={() => { if (showTok !== t.code) setShowTok(t.code); navigator.clipboard.writeText(t.code); }}>{showTok === t.code ? "Tampil" : "Lihat & salin"}</button>
          <span className="small">{t.user_id ? `user: ${t.username || "#" + t.user_id}` : t.buyer_note || "belum terjual"} · {t.used}/{t.quota}</span>
          <span className={"tag " + (t.status === "blocked" ? "failed" : "done")}>{t.status}</span>
          <div className="row" style={{ marginLeft: "auto" }}>
            {t.status === "pending" && t.user_id && <button className="btn sm" onClick={async () => { await api("/api/admin/users", { id: t.user_id, action: "approve", quota: t.quota }); reload(); }}>Setujui akun & aktifkan</button>}
            <button className="btn sm ghost" onClick={async () => { const q = prompt("Kuota baru:", String(t.quota)); if (q) { await api("/api/admin/tokens", { action: "quota", id: t.id, quota: +q }); reload(); } }}>Kuota</button>
            <button className="btn sm ghost" onClick={async () => { await api("/api/admin/tokens", { action: "reset", id: t.id }); say("Pemakaian direset"); reload(); }}>Reset pakai</button>
            <button className="btn sm ghost" onClick={async () => { await api("/api/admin/tokens", { action: "block", id: t.id }); reload(); }}>{t.status === "blocked" ? "Buka" : "Blokir"}</button>
          </div>
        </div>
      ))}
    </div>
  </>;
}

function NewUser({ reload, say }: any) {
  const [u, setU] = useState(""), [p, setP] = useState(""), [q, setQ] = useState(10), [err, setErr] = useState("");
  return (
    <form className="panel" onSubmit={async (e) => { e.preventDefault(); const r = await api("/api/admin/users", { action: "create", username: u, password: p, quota: q }); if (r.error) setErr(r.error); else { setU(""); setP(""); setErr(""); say("Pengguna dibuat"); reload(); } }}>
      <b>Tambah pengguna langsung aktif (email + token otomatis)</b>
      <div className="row" style={{ marginTop: 10, flexWrap: "wrap" }}>
        <input className="search" style={{ width: 180 }} placeholder="email" value={u} onChange={(e) => setU(e.target.value)} required />
        <input className="search" style={{ width: 180 }} type="password" placeholder="password" value={p} onChange={(e) => setP(e.target.value)} required />
        <input className="search" style={{ width: 100 }} value={q} onChange={(e) => setQ(+e.target.value)} inputMode="numeric" />
        <button className="btn">Tambah</button>
      </div>
      {err && <div className="err">{err}</div>}
    </form>
  );
}

function Settings({ st, setSt, onSaved }: any) {
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement>) => setSt({ ...st, [k]: e.target.value });
  return (
    <div className="panel">
      <label className="field">Judul aplikasi<input value={st.title ?? ""} onChange={set("title")} /></label>
      <label className="field">Tagline<input value={st.tagline ?? ""} onChange={set("tagline")} /></label>
      <label className="field">Nomor WhatsApp admin (62...)<input value={st.wa_number ?? ""} onChange={set("wa_number")} /></label>
      <label className="field">Username Telegram admin (opsional, mis. @joglo_admin) — untuk tombol kirim kode via Telegram<input value={st.tg_username ?? ""} onChange={set("tg_username")} /></label>
      <label className="field">Pesan awal WhatsApp<input value={st.wa_message ?? ""} onChange={set("wa_message")} /></label>
      <label className="field">Lisensi<input value={st.license ?? ""} onChange={set("license")} /></label>
      <label className="field">Maksimal akun AI per token<input value={st.token_cap ?? ""} onChange={set("token_cap")} inputMode="numeric" /></label>
      <button className="btn" onClick={async () => { await api("/api/admin/settings", st); onSaved(); }}>Simpan pengaturan</button>
    </div>
  );
}
