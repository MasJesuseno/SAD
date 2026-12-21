#!/usr/bin/env bash
# Update server production LAZISMU SAD.
# Jalankan dari komputer ini (Git Bash / Linux / macOS):
#   bash deploy.sh             -> push ke git, pull di server, build, restart backend
#   bash deploy.sh --db-push   -> sekaligus sinkronkan skema database (prisma db push)
#   bash deploy.sh --seed      -> sekaligus jalankan seed (PERHATIAN: reset izin role ke bawaan)
#   bash deploy.sh --no-push   -> lewati push ke git
#
# Konfigurasi server diambil dari deploy.env (salin dari deploy.env.example).

set -euo pipefail

cd "$(dirname "$0")"

CONFIG_FILE="${DEPLOY_ENV_FILE:-deploy.env}"
if [[ -f "$CONFIG_FILE" ]]; then
  set -a
  # shellcheck disable=SC1090
  source "$CONFIG_FILE"
  set +a
fi

if [[ "${1:-}" == "--help" || "${1:-}" == "-h" ]]; then
  sed -n '2,9p' "$0" | sed 's/^# \{0,1\}//'
  exit 0
fi

: "${DEPLOY_HOST:?Isi DEPLOY_HOST di deploy.env (salin dari deploy.env.example)}"
: "${DEPLOY_USER:?Isi DEPLOY_USER di deploy.env}"
DEPLOY_PORT="${DEPLOY_PORT:-22}"
DEPLOY_PATH="${DEPLOY_PATH:-/var/www/sad}"
DEPLOY_BRANCH="${DEPLOY_BRANCH:-main}"
PM2_APP="${PM2_APP:-lazismu-sad-backend}"
BACKEND_SERVICE="${BACKEND_SERVICE:-}"
SSH_KEY="${SSH_KEY:-}"
HEALTH_URL="${HEALTH_URL:-}"
RUN_SEED="${RUN_SEED:-0}"
RUN_DB_PUSH="${RUN_DB_PUSH:-0}"
LOCAL_PUSH="${LOCAL_PUSH:-1}"

for arg in "$@"; do
  case "$arg" in
    --seed) RUN_SEED=1 ;;
    --db-push) RUN_DB_PUSH=1 ;;
    --no-push) LOCAL_PUSH=0 ;;
    *) echo "Opsi tidak dikenal: $arg (pakai --help)"; exit 1 ;;
  esac
done

SSH_OPTS=(-p "$DEPLOY_PORT" -o StrictHostKeyChecking=accept-new)
if [[ -n "$SSH_KEY" ]]; then
  SSH_OPTS+=(-i "$SSH_KEY")
fi
TARGET="$DEPLOY_USER@$DEPLOY_HOST"

if [[ "$LOCAL_PUSH" == "1" ]]; then
  echo "==> Push commit lokal ke origin/$DEPLOY_BRANCH"
  git push origin "$DEPLOY_BRANCH"
fi

echo "==> Update server $TARGET ($DEPLOY_PATH)"
ssh "${SSH_OPTS[@]}" "$TARGET" bash -s -- \
  "$DEPLOY_PATH" "$DEPLOY_BRANCH" "$PM2_APP" "$BACKEND_SERVICE" "$RUN_SEED" "$RUN_DB_PUSH" <<'REMOTE'
set -euo pipefail

DEPLOY_PATH="$1"
BRANCH="$2"
PM2_APP="$3"
BACKEND_SERVICE="$4"
RUN_SEED="$5"
RUN_DB_PUSH="$6"

cd "$DEPLOY_PATH"

echo "==> [server] Ambil kode terbaru ($BRANCH)"
git fetch origin "$BRANCH"
git checkout "$BRANCH"
git pull --ff-only origin "$BRANCH"

echo "==> [server] Backend: install, generate Prisma, build"
cd backend
npm ci --no-audit --no-fund
npm run prisma:generate

if [[ "$RUN_DB_PUSH" == "1" ]]; then
  echo "==> [server] Sinkronisasi skema database"
  npm run prisma:push
fi

npm run build

if [[ "$RUN_SEED" == "1" ]]; then
  echo "==> [server] Seed data bawaan"
  npm run seed
fi

echo "==> [server] Frontend: install dan build"
cd ../frontend
npm ci --no-audit --no-fund
npm run build
cd ..

echo "==> [server] Restart backend"
if command -v pm2 >/dev/null 2>&1 && pm2 describe "$PM2_APP" >/dev/null 2>&1; then
  pm2 reload "$PM2_APP" --update-env || pm2 restart "$PM2_APP" --update-env
  pm2 save >/dev/null 2>&1 || true
  echo "Backend di-reload lewat PM2 ($PM2_APP)."
elif [[ -n "$BACKEND_SERVICE" ]] && command -v systemctl >/dev/null 2>&1; then
  sudo systemctl restart "$BACKEND_SERVICE"
  echo "Backend di-restart lewat systemd ($BACKEND_SERVICE)."
else
  echo "PERINGATAN: backend belum di-restart otomatis."
  echo "Set PM2_APP (pm2) atau BACKEND_SERVICE (systemd) di deploy.env,"
  echo "atau restart backend secara manual."
fi
REMOTE

if [[ -n "$HEALTH_URL" ]]; then
  echo "==> Cek kesehatan: $HEALTH_URL"
  ok=0
  for _ in 1 2 3 4 5 6 7 8 9 10; do
    if curl -fsS --max-time 5 "$HEALTH_URL" >/dev/null 2>&1; then
      ok=1
      break
    fi
    sleep 2
  done
  if [[ "$ok" == "1" ]]; then
    echo "Server merespons dengan baik."
  else
    echo "PERINGATAN: $HEALTH_URL tidak merespons. Cek log backend di server."
    exit 1
  fi
fi

echo "==> Selesai."
