import Database from "better-sqlite3";
import bcrypt from "bcryptjs";
import fs from "fs";
import path from "path";

export const DATA_DIR = process.env.DATA_DIR || path.join(process.cwd(), "data");
export const MEDIA_DIR = path.join(DATA_DIR, "media");
export const UPLOAD_DIR = path.join(DATA_DIR, "uploads");
for (const d of [DATA_DIR, MEDIA_DIR, UPLOAD_DIR]) fs.mkdirSync(d, { recursive: true });

const db = new Database(path.join(DATA_DIR, "joglo.db"));
db.pragma("journal_mode = WAL");

db.exec(`
CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY, username TEXT UNIQUE, password_hash TEXT, role TEXT DEFAULT 'user', status TEXT DEFAULT 'pending', created_at TEXT DEFAULT CURRENT_TIMESTAMP, last_login TEXT, vpn_proxy_enc TEXT DEFAULT '', vpn_proxy_enabled INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS tokens (id INTEGER PRIMARY KEY, code TEXT UNIQUE, quota INTEGER DEFAULT 10, used INTEGER DEFAULT 0, status TEXT DEFAULT 'active', buyer_note TEXT DEFAULT '', user_id INTEGER, created_at TEXT DEFAULT CURRENT_TIMESTAMP, activated_at TEXT);
CREATE TABLE IF NOT EXISTS ai_accounts (id INTEGER PRIMARY KEY, user_id INTEGER, provider TEXT, label TEXT, username_enc TEXT DEFAULT '', password_enc TEXT DEFAULT '', api_key_enc TEXT DEFAULT '', created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS jobs (id INTEGER PRIMARY KEY, user_id INTEGER, ai_account_id INTEGER, provider TEXT, kind TEXT, ratio TEXT, duration INTEGER, prompt TEXT, character_path TEXT, status TEXT DEFAULT 'queued', progress INTEGER DEFAULT 0, error TEXT DEFAULT '', result_path TEXT DEFAULT '', result_type TEXT DEFAULT '', external_id TEXT DEFAULT '', phase TEXT DEFAULT '', created_at TEXT DEFAULT CURRENT_TIMESTAMP, updated_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT);
`);

// Migrasi ringan: konfigurasi proxy VPN pribadi per pengguna.
{
  const ucols = (db.prepare("PRAGMA table_info(users)").all() as { name: string }[]).map((c) => c.name);
  if (!ucols.includes("vpn_proxy_enc")) db.exec("ALTER TABLE users ADD COLUMN vpn_proxy_enc TEXT DEFAULT ''");
  if (!ucols.includes("vpn_proxy_enabled")) db.exec("ALTER TABLE users ADD COLUMN vpn_proxy_enabled INTEGER DEFAULT 0");
}

// Migrasi ringan: kolom baru untuk streaming hasil tanpa menyimpan file
{
  const cols = (db.prepare("PRAGMA table_info(jobs)").all() as { name: string }[]).map((c) => c.name);
  for (const [name, ddl] of [["stream_kind", "TEXT DEFAULT ''"], ["stream_ref", "TEXT DEFAULT ''"], ["result_b64", "TEXT DEFAULT ''"]] as const) {
    if (!cols.includes(name)) db.exec(`ALTER TABLE jobs ADD COLUMN ${name} ${ddl}`);
  }
}

{
  const tcols = (db.prepare("PRAGMA table_info(tokens)").all() as { name: string }[]).map((c) => c.name);
  if (!tcols.includes("label")) db.exec("ALTER TABLE tokens ADD COLUMN label TEXT DEFAULT ''");
}

const cnt = (t: string) => (db.prepare(`SELECT COUNT(*) c FROM ${t}`).get() as { c: number }).c;
export function makeCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let s = "";
  for (let i = 0; i < 10; i++) s += chars[Math.floor(Math.random() * chars.length)];
  return "JG-" + s.slice(0, 5) + "-" + s.slice(5);
}

export function uniqueCode() {
  let c = makeCode();
  while (db.prepare("SELECT 1 FROM tokens WHERE code=?").get(c)) c = makeCode();
  return c;
}

function seed() {
  db.transaction(() => {
    // Akun admin: login dengan kode admin + password (default Bdstudiosblt.admin / 07061995). Ganti ADMIN_CODE/ADMIN_PASS di .env untuk produksi.
    const aCode = String(process.env.ADMIN_CODE || "Bdstudiosblt.admin").toLowerCase();
    const aPass = process.env.ADMIN_PASS || "07061995";
    if ((db.prepare("SELECT COUNT(*) c FROM users").get() as { c: number }).c === 0) {
      const r = db.prepare("INSERT OR IGNORE INTO users (username,password_hash,role,status) VALUES (?,?,?,?)").run(aCode, bcrypt.hashSync(aPass, 10), "admin", "active");
      const uid = Number(r.lastInsertRowid) || (db.prepare("SELECT id FROM users WHERE username=?").get(aCode) as { id: number }).id;
      let c = uniqueCode();
      db.prepare("INSERT INTO tokens (code,quota,used,status,user_id,label,activated_at) VALUES (?,?,?,?,?,?,?)").run(c, 999999, 0, "active", uid, "admin", "admin");
      console.log("[joglo] admin dibuat:", aCode);
    }
    const st = db.prepare("INSERT OR IGNORE INTO settings (key,value) VALUES (?,?)");
    st.run("title", "JOGLO Virtual");
    st.run("tagline", "Token AI, Generate Gambar & Video");
    st.run("wa_number", "6289607895115");
    st.run("tg_username", "");
    st.run("wa_message", "Halo admin, saya mau beli token JOGLO Virtual");
    st.run("license", "Lisensi: lifetime");
    st.run("token_cap", "3");
    db.prepare("UPDATE settings SET value='6289607895115' WHERE key='wa_number' AND value='6281234567890'").run();
    st.run("vpn_label", "VPN");
  })();
}
try { seed(); } catch (e) { console.error("[joglo] seed dilewati:", (e as Error).message); }

export default db;
