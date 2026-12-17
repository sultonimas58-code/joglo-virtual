import postgres from "postgres";
import bcrypt from "bcryptjs";

/**
 * Versi Vercel: database PostgreSQL (Neon, gratis) menggantikan SQLite.
 * Isi DATABASE_URL di env Vercel (Neon/Vercel Postgres).
 */
const sql = postgres(process.env.DATABASE_URL || "postgresql://none@none/none", { max: 2, prepare: false, idle_timeout: 20, connect_timeout: 15, onnotice: () => {} });
export const qa = async (t: string, p: unknown[] = []) => (await sql.unsafe(t, p as any[])) as Record<string, any>[];
export const q = async (t: string, p: unknown[] = []) => (await qa(t, p))[0];
export const run = async (t: string, p: unknown[] = []) => ({ id: ((await qa(t, p))[0]?.id ?? 0) as number });

export const TS = "(to_char(now(),'YYYY-MM-DD HH24:MI'))";
export function makeCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let s = "";
  for (let i = 0; i < 10; i++) s += chars[Math.floor(Math.random() * chars.length)];
  return "JG-" + s.slice(0, 5) + "-" + s.slice(5);
}
export async function uniqueCode() {
  for (let i = 0; i < 20; i++) { const c = makeCode(); if (!(await q("SELECT 1 FROM tokens WHERE code=$1", [c]))) return c; }
  return makeCode();
}

async function init() {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL belum diisi (Vercel → Settings → Environment Variables).");
  await qa(`
CREATE TABLE IF NOT EXISTS users (id SERIAL PRIMARY KEY, username TEXT UNIQUE, password_hash TEXT, role TEXT DEFAULT 'user', status TEXT DEFAULT 'pending', created_at TEXT DEFAULT ${TS}, last_login TEXT);
CREATE TABLE IF NOT EXISTS tokens (id SERIAL PRIMARY KEY, code TEXT UNIQUE, quota INTEGER DEFAULT 10, used INTEGER DEFAULT 0, status TEXT DEFAULT 'active', buyer_note TEXT DEFAULT '', user_id INTEGER, created_at TEXT DEFAULT ${TS}, activated_at TEXT, label TEXT DEFAULT '');
CREATE TABLE IF NOT EXISTS ai_accounts (id SERIAL PRIMARY KEY, user_id INTEGER, provider TEXT, label TEXT, username_enc TEXT DEFAULT '', password_enc TEXT DEFAULT '', api_key_enc TEXT DEFAULT '', created_at TEXT DEFAULT ${TS});
CREATE TABLE IF NOT EXISTS jobs (id SERIAL PRIMARY KEY, user_id INTEGER, ai_account_id INTEGER, provider TEXT, kind TEXT, ratio TEXT, duration INTEGER, prompt TEXT, character_path TEXT DEFAULT '', character_b64 TEXT DEFAULT '', status TEXT DEFAULT 'queued', progress INTEGER DEFAULT 0, error TEXT DEFAULT '', result_type TEXT DEFAULT '', external_id TEXT DEFAULT '', phase TEXT DEFAULT '', stream_kind TEXT DEFAULT '', stream_ref TEXT DEFAULT '', result_b64 TEXT DEFAULT '', created_at TEXT DEFAULT ${TS}, updated_at TEXT DEFAULT ${TS});
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT);
`);
  await qa("ALTER TABLE jobs ADD COLUMN IF NOT EXISTS character_b64 TEXT DEFAULT ''");
  await qa("ALTER TABLE jobs ADD COLUMN IF NOT EXISTS stream_kind TEXT DEFAULT ''");
  await qa("ALTER TABLE jobs ADD COLUMN IF NOT EXISTS stream_ref TEXT DEFAULT ''");
  await qa("ALTER TABLE jobs ADD COLUMN IF NOT EXISTS result_b64 TEXT DEFAULT ''");
  await qa("ALTER TABLE tokens ADD COLUMN IF NOT EXISTS label TEXT DEFAULT ''");

  const n = Number((await q("SELECT COUNT(*)::int c FROM users"))?.c || 0);
  if (n === 0) {
    const aCode = String(process.env.ADMIN_CODE || "Bdstudiosblt.admin").toLowerCase();
    const aPass = String(process.env.ADMIN_PASS || "07061995");
    const hash = bcrypt.hashSync(aPass, 10);
    const u = await q("INSERT INTO users (username,password_hash,role,status) VALUES ($1,$2,'admin','active') ON CONFLICT (username) DO NOTHING RETURNING id", [aCode, hash]);
    const uid = u?.id ?? (await q("SELECT id FROM users WHERE username=$1", [aCode]))?.id;
    if (uid) await q("INSERT INTO tokens (code,quota,used,status,user_id,label,activated_at) VALUES ($1,999999,0,'active',$2,'admin',$3)", [await uniqueCode(), uid, new Date().toISOString().slice(0, 16).replace("T", " ")]);
  }
  const defaults: [string, string][] = [
    ["title", "JOGLO Virtual"], ["tagline", "Token AI, Generate Gambar & Video"], ["wa_number", "6289607895115"], ["tg_username", ""],
    ["wa_message", "Halo admin, saya mau beli token JOGLO Virtual"], ["license", "Lisensi: lifetime"], ["token_cap", "3"], ["vpn_label", "VPN"],
  ];
  for (const [k, v] of defaults) await q("INSERT INTO settings (key,value) VALUES ($1,$2) ON CONFLICT (key) DO NOTHING", [k, v]);
}

let readyP: Promise<void> | null = null;
export const ready = () => (readyP ??= init().catch((e) => { readyP = null; throw e; }));
