# JOGLO Virtual

Web untuk jual-beli **token AI** (lewat WA) dengan fitur **Generate Gambar & Video**. Setiap user memakai **akun AI miliknya sendiri** (maksimal 3 akun), dan hasil generate dikirim **langsung ke server AI akun user tersebut**.

## Alur
1. User membuka **/login → Daftar**, mengisi **email + password**. Sistem membuatkan **token khusus** (mis. `JG-XXXXX-XXXXX`) yang tampil di halaman dan tombol **"Kirim kode ke WhatsApp admin"** (ke 089607895115) / Telegram.
2. **Admin** membuka **/admin → Pengguna**, melihat user yang "Menunggu", lalu menekan **Aktifkan** (kuota token bisa diatur). User lalu bisa masuk.
   Admin juga bisa membuat token siap jual di **Token → "Buat token baru"** (untuk dijual lewat WA); pembeli yang daftar dengan memasukkan token itu langsung aktif.
3. User membuka **Akun AI Saya** → **+ Tambah** (maks 3): pilih layanan, nama akun, username & password akun AI (disimpan terenkripsi, untuk tombol "Buka"), dan **kunci API** akun AI miliknya.
4. Otomatis masuk ke halaman **Generate**: pilih Gambar / Video, tulis prompt, unggah gambar karakter (opsional), pilih rasio (9:16, 16:9, 1:1, 3:4, 4:3, 21:9), durasi video 5 / 10 / 15 / 30 detik → **Generate**.
5. Proses berjalan di latar belakang (worker di server). Persentase dan hasil (preview + tombol unduh) muncul otomatis; riwayat hasil tersimpan.
6. Setiap generate memotong **1 kuota token**. Jika generate gagal, kuota dikembalikan otomatis.

## VPN tertanam
Semua koneksi keluar aplikasi (ke server AI user) **lewat VPN WireGuard** (container `gluetun`):
- Aplikasi berjalan di jaringan container VPN (`network_mode: service:vpn`); port 3000 dibuka dari container VPN.
- Isi variabel `VPN_*` di `.env` (lihat `.env.example`): penyedia (custom/mullvad/nordvpn/dll.), endpoint, kunci WireGuard.
- Status VPN tampil di halaman sebagai badge 🔒 VPN (IP + negara keluar) lewat `GET /api/vpn`.
- Alternatif proxy: `VPN_PROXY_URL=socks5://...` — semua panggilan AI lewat proxy itu.
- Mode tanpa Docker: jalankan VPN di VPS (mis. `wg-quick up wg0`) lalu pakai `VPN_PROXY_URL` bila perlu.

## Hasil video tidak disimpan
JOGLO **hanya penghubung**: saat video selesai, JOGLO tidak mengunduh file. Tombol "Buka / unduh video" adalah `GET /api/stream/{jobId}` yang **mem-proxy langsung** dari server AI (Muse/OpenAI/Manus) memakai kunci API user, lewat VPN. Gambar kecil (hasil Muse Image/OpenAI) disimpan di database. Tautan Muse berlaku ±30 hari.

## Kuota & notifikasi
- Setiap generate memotong 1 kuota token; gagal = kuota dikembalikan.
- Sisa ≤2 → peringatan kuning. Habis → notifikasi merah, form generate terkunci, dan tombol **"Masuk sendiri ke akun AI"** + **"Beli token via WA"**.
- Admin mengatur maksimal akun AI per token (Pengaturan → "Maksimal akun AI per token", default 3; isi 1 bila ingin 1 akun per token).

## Layanan AI yang didukung: Muse + Manus
| Layanan | Gambar | Video | Catatan |
|---|---|---|---|
| **Muse AI (Meta Model API)** | ✅ Muse Image 2 | ✅ Muse Video 2 (4–30 detik, bersuara, referensi karakter) | Ambil kunci di dev.meta.ai |
| **Manus** | ✅ | ✅ | Agen Manus, 2–10 menit per hasil, memakai kredit akun Manus |

> ChatGPT, Muse, dan Manus tidak punya login resmi "username + password" untuk diotomasi dari server**. Karena itu generate memakai **kunci API** milik user (jalur resmi, aman dari banned). Username/password tetap bisa disimpan untuk tombol **Buka** (login manual di situs layanan).

## Panel Admin (`/admin`)
Login admin memakai **kode khusus**, bukan email: pada halaman `/login`, kolom **Email / kode admin** diisi `Bdstudiosblt.admin` dan password `07061995` (bisa diganti lewat `ADMIN_CODE` dan `ADMIN_PASS` di `.env`).

- **Token**: buat token (siap jual), lihat/salin, kuota, reset pemakaian, blokir. Statistik siap jual / terikat user / menunggu.
- **Pengguna**: aktifkan, blokir, hapus, reset password, jadikan admin, tambah user langsung aktif.
- **Akun AI User**: daftar akun user (tanpa membocorkan kunci).
- **Generate**: log semua job.
- **Pengaturan**: judul, tagline, **nomor WA admin** dan pesan awal (tombol "Beli token via WhatsApp"), lisensi.

## Pasang di VPS (Docker)
```bash
sudo apt update && sudo apt install -y docker.io docker-compose-v2
cp .env.example .env && nano .env     # ADMIN_CODE, ADMIN_PASS, SESSION_SECRET, ENC_KEY
sudo docker compose up -d --build
```
Buka `http://IP-VPS:3000`. Tambah domain + HTTPS dengan Caddy:
```bash
sudo apt install -y caddy
printf 'domain-anda.com {\n  reverse_proxy localhost:3000\n}\n' | sudo tee /etc/caddy/Caddyfile
sudo systemctl reload caddy
```

### VPS kecil (RAM 1 GB)
Tambahkan swap agar build Node tidak kehabisan memori:
```bash
sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
```

## Tanpa Docker (Node.js 20+)
```bash
cp .env.example .env
npm ci
DATA_DIR=/tmp/jg-build npm run build
cp -r .next/static .next/standalone/.next/static
node .next/standalone/server.js
```

## Keamanan
- `SESSION_SECRET` dan `ENC_KEY`: string acak panjang. **Jangan diganti setelah ada data** (password & kunci API akun tersimpan tidak bisa dibaca lagi).
- Data: `./data/joglo.db` (database), `data/media` (hasil), `data/uploads` (gambar karakter). Backup = salin folder `data/`.
- **Ganti `ADMIN_CODE` dan `ADMIN_PASS` sebelum dibuka ke internet** (jangan bagikan di chat/screenshot).
- Hasil video Muse di server Meta tersimpan 30 hari, tetapi JOGLO langsung mengunduhnya ke server Anda.

## VPN gratis (Cloudflare WARP)
Lihat `.env.warp.example`: jalankan `wgcf register && wgcf generate`, salin PrivateKey ke `WIREGUARD_PRIVATE_KEY`, lalu `sudo docker compose up -d --build`. Cek badge 🔒 VPN di web: IP harus berbeda dari IP VPS. Jika VPN putus, aplikasi otomatis berhenti keluar (fail-closed).
