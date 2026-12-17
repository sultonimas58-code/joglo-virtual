# JOGLO Virtual (versi Vercel)

Versi serverless untuk Vercel. Fitur sama dengan versi VPS: daftar email, token jual-beli via WA, panel admin (kode khusus), akun AI milik user (Muse/Manus), generate gambar/video, kuota habis + notifikasi.

## Perbedaan dengan versi VPS
| | VPS (folder utama repo) | Vercel (folder `vercel/`) |
|---|---|---|
| Database | SQLite (file) | PostgreSQL (Neon, gratis) |
| VPN tertanam | ✅ Cloudflare WARP (gluetun) | ❌ tidak ada (serverless) |
| Worker latar belakang | ✅ proses di server | Polling browser setiap beberapa detik (limit fungsi 60 detik) |
| Hasil video | Tidak disimpan, diproxy | Sama: tidak disimpan, diproxy (maks ~4,5 MB per respons; video besar tetap bisa diunduh) |
| Gambar karakter | File di server | Data URL di database (maks 3 MB) |

## Deploy
1. Buat database gratis di [neon.tech](https://neon.tech), salin `DATABASE_URL` (dengan `?sslmode=require`).
2. Di Vercel: **Add New Project** → import repo `joglo-virtual` → **Root Directory: `vercel`** → Framework: Next.js.
3. Tambahkan Environment Variables (lihat `.env.example`): `DATABASE_URL`, `SESSION_SECRET`, `ENC_KEY`, `ADMIN_CODE`, `ADMIN_PASS`.
4. Deploy. Tabel dibuat otomatis saat pertama dibuka.
5. Login admin: kode `Bdstudiosblt.admin` (kolom "Email / kode admin") + password `07061995`. **Ganti lewat env sebelum publik.**

## Catatan
- Vercel Hobby membatasi durasi fungsi 60 detik. Video Muse yang dibuat lebih dari 1 menit tetap berjalan, karena status dicek bertahap lewat polling browser.
- Generate memakai kunci API akun AI milik user, terenkripsi di database.
