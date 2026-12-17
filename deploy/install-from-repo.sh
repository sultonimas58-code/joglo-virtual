#!/usr/bin/env bash
# Pasang JOGLO Virtual + VPN Cloudflare WARP (gratis) langsung dari repo GitHub. Ubuntu 24.04.
# Pemakaian:  bash install-from-repo.sh <URL_REPO_GIT>   (contoh: https://TOKEN@github.com/user/repo.git)
set -e
REPO="${1:-https://github.com/sultonimas58-code/joglo-virtual.git}"
APP=/opt/joglo
PORT=3000
echo "== 1/6 Paket dasar =="
export DEBIAN_FRONTEND=noninteractive
apt-get update -y >/dev/null
apt-get install -y -q git curl ca-certificates openssl nodejs docker.io docker-compose-v2 >/dev/null
systemctl enable --now docker >/dev/null 2>&1
echo "== 2/6 Swap 2 GB =="
if ! swapon --show | grep -q /swapfile; then
  fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile >/dev/null && swapon /swapfile
  grep -q '/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi
echo "== 3/6 Ambil kode dari GitHub =="
rm -rf "$APP"; git clone -q "$REPO" "$APP"; cd "$APP"; mkdir -p data
echo "== 4/6 Daftar VPN gratis (Cloudflare WARP) =="
cat > /tmp/warp.mjs <<'JS'
import crypto from "node:crypto";
const { privateKey, publicKey } = crypto.generateKeyPairSync("x25519");
const priv = privateKey.export({ type: "pkcs8", format: "der" }).subarray(-32);
const pub = publicKey.export({ type: "spki", format: "der" }).subarray(-32);
const b = (x) => Buffer.from(x).toString("base64");
const body = { key: b(pub), install_id: "", fcm_token: "", tos: new Date().toISOString().replace("Z", "+00:00"), model: "PC", type: "Linux", locale: "en_US" };
const r = await fetch("https://api.cloudflareclient.com/v0i1909051800/reg", { method: "POST", headers: { "content-type": "application/json", "user-agent": "okhttp/3.12.1", "cf-client-version": "a-6.11-2223" }, body: JSON.stringify(body) });
const j = await r.json().catch(() => ({})); const c = j.result?.config;
if (!c) process.exit(1);
console.log("WARP_PRIV=" + b(priv)); console.log("WARP_ADDR=" + c.interface.addresses.v4); console.log("WARP_PEER=" + c.peers[0].public_key);
JS
OUT=$(node /tmp/warp.mjs) || OUT="WARP_PRIV=GANTI WARP_ADDR=172.16.0.2 WARP_PEER=bmXOC+F1FxEMF9dyiK2H5/1SUtzH0JuVo51h2wPfgyo="
WP=$(echo "$OUT" | sed -n 's/^WARP_PRIV=//p'); WA=$(echo "$OUT" | sed -n 's/^WARP_ADDR=//p'); WR=$(echo "$OUT" | sed -n 's/^WARP_PEER=//p')
echo "== 5/6 Tulis .env =="
cat > .env <<ENV
ADMIN_CODE=Bdstudiosblt.admin
ADMIN_PASS=07061995
SESSION_SECRET=$(openssl rand -hex 32)
ENC_KEY=$(openssl rand -hex 32)
DATA_DIR=/app/data
APP_PORT=$PORT
VPN_SERVICE_PROVIDER=custom
VPN_TYPE=wireguard
VPN_ENDPOINT_IP=162.159.192.1
VPN_ENDPOINT_PORT=2408
WIREGUARD_PUBLIC_KEY=$WR
WIREGUARD_PRIVATE_KEY=$WP
WIREGUARD_ADDRESSES=$WA/32
WIREGUARD_MTU=1280
FIREWALL_OUTBOUND_SUBNETS=172.16.0.0/12,10.0.0.0/8
ENV
chmod 600 .env
echo "== 6/6 Build & nyalakan (10-20 menit di RAM 1 GB) =="
docker compose up -d --build 2>&1 | tail -5
for i in $(seq 1 120); do curl -s -m 3 -o /dev/null "http://127.0.0.1:$PORT/login" && READY=1 && break; sleep 10; done
IP=$(curl -s -m 5 https://api.ipify.org || echo IP-VPS)
echo; echo "=============================================="
[ "$READY" = 1 ] && echo "BERHASIL! Buka: http://$IP:$PORT" || echo "Belum siap. Cek: cd $APP && docker compose logs -f"
echo "Admin: Bdstudiosblt.admin / 07061995  (GANTI di $APP/.env sebelum publik)"
echo "=============================================="
