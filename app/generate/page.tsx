"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, Brand, Toast, useInfo, useToast } from "@/lib/ui";
import { useVpn, VpnBadge } from "@/lib/notify";

export default function GeneratePage() {
  const info = useInfo();
  const vpn = useVpn();
  const [tok, setTok] = useState<any>(null);
  const { msg, say } = useToast();
  const [accs, setAccs] = useState<any[]>([]);
  const [accId, setAccId] = useState<string>("");
  const [kind, setKind] = useState<"image" | "video">("video");
  const [prompt, setPrompt] = useState("");
  const [ratio, setRatio] = useState("9:16");
  const [dur, setDur] = useState(5);
  const [char, setChar] = useState<{ file: string; url: string } | null>(null);
  const [job, setJob] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [hist, setHist] = useState<any[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    const d = await api("/api/ai-accounts", undefined, "GET");
    setAccs(d.accounts || []);
    setTok(d.token);
    const q = new URLSearchParams(window.location.search).get("a");
    setAccId(q && d.accounts?.find((a: any) => String(a.id) === q) ? q : d.accounts?.[0] ? String(d.accounts[0].id) : "");
    const h = await api("/api/jobs", undefined, "GET");
    setHist(h.jobs || []);
  }, []);
  useEffect(() => { load(); }, [load]);

  const acc = accs.find((a) => String(a.id) === accId);
  const p = info?.providers.find((x: any) => x.key === acc?.provider);
  useEffect(() => { if (p && !p.ratios.includes(ratio)) setRatio(p.ratios[0]); }, [p]); // eslint-disable-line

  // polling job aktif
  useEffect(() => {
    if (!job || job.status === "done" || job.status === "failed") return;
    const t = setInterval(async () => {
      const j = await api(`/api/jobs/${job.id}`, undefined, "GET");
      if (!j.error) { setJob(j); if (j.status === "done" || j.status === "failed") { api("/api/jobs", undefined, "GET").then((h) => setHist(h.jobs || [])); if (j.status === "done") say("Selesai! Hasil siap diunduh."); } }
    }, 4000);
    return () => clearInterval(t);
  }, [job, say]);

  async function pickFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]; if (!f) return;
    const fd = new FormData(); fd.append("file", f);
    const r = await fetch("/api/upload", { method: "POST", body: fd }); const j = await r.json();
    if (j.error) return say(j.error);
    setChar({ file: j.file, url: URL.createObjectURL(f) });
  }
  async function submit(e: React.FormEvent) {
    e.preventDefault(); if (!acc) return say("Tambahkan akun AI dulu.");
    setBusy(true);
    const j = await api("/api/jobs", { ai_account_id: acc.id, kind, prompt, ratio, duration: dur, character: char?.file || "" });
    setBusy(false);
    if (j.error) return say(j.error);
    setJob({ id: j.id, kind, status: "queued", progress: 0, result: "" });
  }

  if (!info) return <div className="empty">Memuat...</div>;
  return (
    <div className="wrap">
      <div className="row between"><Brand title={info.settings.title} tagline="Generate Gambar & Video" /><Link className="btn sm ghost" href="/">Akun Saya</Link></div>
      <div className="row" style={{ marginTop: 10 }}><VpnBadge vpn={vpn} /></div>

      {tok && tok.left <= 0 ? (
        <div className="panel" style={{ marginTop: 16, borderColor: "var(--red)" }}>
          <b style={{ color: "var(--red)" }}>🔔 Kuota token habis ({tok.used}/{tok.quota})</b>
          <div className="small" style={{ margin: "8px 0" }}>Generate lewat JOGLO terkunci. Silakan login sendiri ke akun AI Anda, atau beli token baru via WA.</div>
          <div className="row" style={{ flexWrap: "wrap" }}>
            {info.providers.map((p: any) => <a key={p.key} className="btn sm ghost" href={p.site} target="_blank" rel="noreferrer">Masuk ke {p.name}</a>)}
            {info.settings.wa_number && <a className="btn sm" style={{ background: "#1f8a4c" }} href={`https://wa.me/${String(info.settings.wa_number).replace(/[^0-9]/g, "")}?text=${encodeURIComponent("Halo admin, saya mau beli token lagi")}`} target="_blank" rel="noreferrer">Beli token via WA</a>}
          </div>
        </div>
      ) : accs.length === 0 ? (
        <div className="panel empty" style={{ marginTop: 16 }}>Belum ada akun AI. <Link href="/">Tambah akun AI Anda</Link></div>
      ) : (
        <form className="panel" style={{ marginTop: 16 }} onSubmit={submit}>
          {tok && tok.left <= 2 && <div className="small" style={{ color: "#ffd166", marginBottom: 10 }}>⚠️ Sisa kuota {tok.left} generate.</div>}
          {accs.length > 1 && (
            <label className="field">Akun AI<select value={accId} onChange={(e) => setAccId(e.target.value)}>{accs.map((a) => <option key={a.id} value={a.id}>{a.label} ({info.providers.find((x: any) => x.key === a.provider)?.name})</option>)}</select></label>
          )}
          {accs.length === 1 && <div className="small" style={{ marginBottom: 10 }}>Akun: <b style={{ color: "var(--text)" }}>{acc.label}</b> · {p?.name}</div>}

          <div className="field">Buat apa?<div className="chips">
            <button type="button" className={"chip" + (kind === "image" ? " on" : "")} onClick={() => setKind("image")}>🖼️ Gambar</button>
            <button type="button" className={"chip" + (kind === "video" ? " on" : "")} onClick={() => setKind("video")}>🎬 Video</button>
          </div></div>

          <label className="field">Prompt<textarea className="search" value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder="Contoh: seorang penari joglo memakai kebaya emas di halaman candi saat senja, kamera perlahan mendekat" maxLength={3000} required /></label>

          <div className="field">Karakter (opsional)<div className="row">
            <button type="button" className="btn sm ghost" onClick={() => fileRef.current?.click()}>📷 {char ? "Ganti gambar" : "Unggah gambar karakter"}</button>
            {char && <img src={char.url} alt="karakter" style={{ width: 54, height: 54, objectFit: "cover", borderRadius: 10 }} />}
            <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" style={{ display: "none" }} onChange={pickFile} />
          </div><span className="small">Dipakai sebagai referensi karakter (didukung penuh di Muse AI).</span></div>

          <div className="field">Rasio<div className="chips">{(p?.ratios || []).map((r: string) => <button type="button" key={r} className={"chip" + (ratio === r ? " on" : "")} onClick={() => setRatio(r)}>{r}</button>)}</div></div>

          {kind === "video" && <div className="field">Durasi<div className="chips">{(p?.durations || [5, 10, 15, 30]).map((x: number) => <button type="button" key={x} className={"chip" + (dur === x ? " on" : "")} onClick={() => setDur(x)}>{x} detik</button>)}</div></div>}

          {p?.note && <div className="small" style={{ marginBottom: 8 }}>ℹ️ {p.note}</div>}
          <button className="btn" style={{ width: "100%" }} disabled={busy}>{busy ? "Mengirim..." : kind === "image" ? "Generate Gambar" : "Generate Video"}</button>
        </form>
      )}

      {job && (
        <div className="panel" style={{ marginTop: 14 }}>
          <div className="row between" style={{ marginBottom: 8 }}>
            <b>{job.kind === "image" ? "Gambar" : "Video"} #{job.id}</b>
            <span className={"tag " + job.status}>{job.status === "queued" ? "antre" : job.status === "running" ? "proses" : job.status === "done" ? "selesai" : "gagal"}</span>
          </div>
          {job.status !== "done" && job.status !== "failed" && <><div className="prog"><i style={{ width: `${job.status === "queued" ? 5 : job.progress || 5}%` }} /></div>
            <div className="small" style={{ marginTop: 6 }}>{job.status === "queued" ? "Menunggu antrean..." : `${job.progress || 5}% · ${acc?.provider === "manus" ? "Agen Manus bekerja, biasanya 2-10 menit" : "Render di server AI Anda, biasanya 1-4 menit"}`}</div></>}
          {job.error && <div className="err">{job.error}</div>}
          {job.result && (
            <div className="result" style={{ marginTop: 10 }}>
              {job.kind === "image" ? <img src={job.result} alt="hasil" /> : <video src={job.result} controls playsInline />}
              {job.kind === "image"
                ? <a className="btn" style={{ display: "block", textAlign: "center", marginTop: 10 }} href={job.result} download={`joglo-${job.id}.png`}>⬇️ Unduh gambar</a>
                : <>
                    <a className="btn" style={{ display: "block", textAlign: "center", marginTop: 10 }} href={job.result} target="_blank" rel="noreferrer">🔗 Buka / unduh video (tautan asli via proxy VPN)</a>
                    <div className="small" style={{ marginTop: 6 }}>Video tidak disimpan di server web. JOGLO hanya meneruskan tautan asli dari server AI Anda (lewat VPN). Tautan berlaku ±30 hari.</div>
                  </>}
            </div>
          )}
        </div>
      )}

      {hist.length > 0 && (
        <div className="panel" style={{ marginTop: 14 }}>
          <b>Riwayat hasil</b>
          <div className="list">{hist.map((h) => (
            <div className="item" key={h.id} style={{ gap: 8 }}>
              <span className="tag">{h.kind === "image" ? "Gambar" : `${h.duration}s`}</span>
              <span style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{h.prompt}</span>
              {h.status === "done" && h.result ? <a className="btn sm" href={h.result} target="_blank" rel="noreferrer">Buka</a> : <span className={"tag " + h.status}>{h.status === "failed" ? "gagal" : "proses"}</span>}
            </div>
          ))}</div>
        </div>
      )}
      <Toast msg={msg} />
    </div>
  );
}
