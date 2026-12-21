#!/usr/bin/env bash
# Update LAZISMU SAD di server production. Jalankan langsung di terminal server (lewat SSH):
#   bash update-server.sh
#   bash update-server.sh --path /var/www/sad
#   bash update-server.sh --db-push
#   bash update-server.sh --seed
#   bash update-server.sh --pm2 nama-app
#   bash update-server.sh --service nama-service
#
# Opsi:
#   --path <folder>    Folder proyek di server (default: folder tempat skrip ini berada)
#   --branch <nama>    Branch git (default: main)
#   --db-push          Ikut sinkronkan skema database (prisma db push)
#   --seed             Ikut jalankan seed (PERHATIAN: reset izin role ke bawaan)
#   --pm2 <nama>       Nama aplikasi PM2 untuk restart backend
#   --service <nama>   Nama service systemd untuk restart backend

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
APP_DIR="$SCRIPT_DIR"
BRANCH="main"
RUN_DB_PUSH=0
RUN_SEED=0
PM2_APP=""
BACKEND_SERVICE=""

usage() {
  sed -n '2,16p' "$0" | sed 's/^# \{0,1\}//'
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --path) APP_DIR="${2:?--path butuh folder}"; shift 2 ;;
    --branch) BRANCH="${2:?--branch butuh nama branch}"; shift 2 ;;
    --db-push) RUN_DB_PUSH=1; shift ;;
    --seed) RUN_SEED=1; shift ;;
    --pm2) PM2_APP="${2:?--pm2 butuh nama aplikasi}"; shift 2 ;;
    --service) BACKEND_SERVICE="${2:?--service butuh nama service}"; shift 2 ;;
    -h|--help) usage; exit 0 ;;
    *) echo "Opsi tidak dikenal: $1 (pakai --help)"; exit 1 ;;
  esac
done

APP_DIR="$(cd "$APP_DIR" && pwd)"
if [[ ! -d "$APP_DIR/.git" ]]; then
  echo "Folder $APP_DIR bukan repositori git."
  echo "Jalankan dengan --path <folder-proyek>, contoh: bash update-server.sh --path /var/www/sad"
  exit 1
fi

cd "$APP_DIR"

echo "==> [1/5] Ambil kode terbaru ($BRANCH) di $APP_DIR"
git fetch origin "$BRANCH"
git checkout "$BRANCH"
git pull --ff-only origin "$BRANCH"

echo "==> [2/5] Backend: install, generate Prisma, build"
cd "$APP_DIR/backend"
npm ci --no-audit --no-fund
npm run prisma:generate

if [[ "$RUN_DB_PUSH" == "1" ]]; then
  echo "==> Sinkronisasi skema database"
  npm run prisma:push
fi

npm run build

if [[ "$RUN_SEED" == "1" ]]; then
  echo "==> Seed data bawaan"
  npm run seed
fi

echo "==> [3/5] Frontend: install dan build"
cd "$APP_DIR/frontend"
npm ci --no-audit --no-fund
npm run build
cd "$APP_DIR"

echo "==> [4/5] Restart backend"
restarted=0

if [[ -n "$PM2_APP" ]]; then
  if command -v pm2 >/dev/null 2>&1; then
    pm2 reload "$PM2_APP" --update-env || pm2 restart "$PM2_APP" --update-env
    pm2 save >/dev/null 2>&1 || true
    echo "Backend di-reload lewat PM2 ($PM2_APP)."
    restarted=1
  else
    echo "PERINGATAN: pm2 tidak ditemukan di PATH."
  fi
elif command -v pm2 >/dev/null 2>&1 && command -v node >/dev/null 2>&1; then
  # Cari aplikasi PM2 yang menjalankan folder backend proyek ini.
  detected_pm2="$(pm2 jlist 2>/dev/null | APP_DIR="$APP_DIR" node -e '
let s = "";
process.stdin.on("data", function (d) { s += d; }).on("end", function () {
  try {
    const list = JSON.parse(s.slice(s.indexOf("[")));
    const appDir = (process.env.APP_DIR || "").replace(/\\/g, "/");
    const hit = list.find(function (p) {
      const env = p.pm2_env || {};
      const cwd = (env.pm_cwd || "").replace(/\\/g, "/");
      const exec = (env.pm_exec_path || "").replace(/\\/g, "/");
      return cwd === appDir + "/backend" || cwd === appDir || exec.indexOf(appDir + "/backend/") === 0;
    });
    if (hit) process.stdout.write(hit.name);
  } catch (e) {}
});' || true)"
  if [[ -n "$detected_pm2" ]]; then
    pm2 reload "$detected_pm2" --update-env || pm2 restart "$detected_pm2" --update-env
    pm2 save >/dev/null 2>&1 || true
    echo "Backend di-reload lewat PM2 ($detected_pm2)."
    restarted=1
  fi
fi

if [[ "$restarted" == "0" && -n "$BACKEND_SERVICE" ]]; then
  sudo systemctl restart "$BACKEND_SERVICE"
  echo "Backend di-restart lewat systemd ($BACKEND_SERVICE)."
  restarted=1
fi

if [[ "$restarted" == "0" ]] && command -v systemctl >/dev/null 2>&1; then
  # Coba cari service systemd yang namanya mengandung lazismu/sad.
  detected_svc="$(systemctl list-units --type=service --state=running --no-legend --no-pager 2>/dev/null | awk '{print $1}' | grep -iE 'lazismu|sad' | head -n1 || true)"
  if [[ -n "$detected_svc" ]]; then
    sudo systemctl restart "$detected_svc"
    echo "Backend di-restart lewat systemd ($detected_svc)."
    restarted=1
  fi
fi

if [[ "$restarted" == "0" ]]; then
  echo "PERINGATAN: backend belum di-restart otomatis."
  echo "Jalankan ulang dengan --pm2 <nama-app> atau --service <nama-service>."
  echo "Atau restart backend secara manual."
fi

echo "==> [5/5] Selesai. Cek versi: curl -s http://localhost:4000/api/version | head -c 200; echo"
