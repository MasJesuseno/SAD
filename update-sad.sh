#!/usr/bin/env bash
# Update server production LAZISMU SAD di folder /www/wwwroot/sad.jenarsuseno.com.
# Jalankan di terminal server:
#   bash update-sad.sh
#   bash update-sad.sh --db-push
#   bash update-sad.sh --db-push --pm2 nama-app
#   bash update-sad.sh --service nama-service
#
# Opsi lain diteruskan ke update-server.sh (lihat: bash update-server.sh --help).

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
APP_DIR="/www/wwwroot/sad.jenarsuseno.com"

for arg in "$@"; do
  if [[ "$arg" == "--help" || "$arg" == "-h" ]]; then
    exec bash "$SCRIPT_DIR/update-server.sh" --help
  fi
done

if [[ ! -d "$APP_DIR" ]]; then
  echo "Folder $APP_DIR tidak ditemukan."
  exit 1
fi

exec bash "$SCRIPT_DIR/update-server.sh" --path "$APP_DIR" "$@"
