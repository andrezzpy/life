#!/usr/bin/env bash
set -euo pipefail

if [[ "${EUID}" -ne 0 ]]; then
  echo "Run as root: sudo bash bootstrap.sh" >&2
  exit 1
fi

APP_DIR="/opt/life"
DATA_DIR="/var/lib/life"
BACKUP_DIR="/var/backups/life"
ENV_DIR="/etc/life"
ARCHIVE="${LIFE_ARCHIVE:-/tmp/life.tar.gz}"
TAILSCALE_AUTHKEY="${TAILSCALE_AUTHKEY:-}"
TAILSCALE_HOSTNAME="${TAILSCALE_HOSTNAME:-life}"
LIFE_TIMEZONE="${LIFE_TIMEZONE:-Europe/Rome}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

if [[ ! -f "$ARCHIVE" ]]; then
  echo "Life archive not found: $ARCHIVE" >&2
  exit 1
fi

export DEBIAN_FRONTEND=noninteractive
apt-get update
apt-get install -y curl ca-certificates gnupg git rsync build-essential python3 sqlite3

curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
apt-get install -y nodejs

curl -fsSL https://tailscale.com/install.sh | sh
timedatectl set-timezone "$LIFE_TIMEZONE"

if ! id -u life >/dev/null 2>&1; then
  useradd --system --create-home --home-dir "$APP_DIR" --shell /bin/bash life
fi

install -d -o life -g life -m 0755 "$APP_DIR"
install -d -o life -g life -m 0700 "$DATA_DIR" "$BACKUP_DIR"
install -d -o root -g life -m 0750 "$ENV_DIR"

tar -xzf "$ARCHIVE" -C "$APP_DIR" --strip-components=1
chown -R life:life "$APP_DIR"

sudo -u life env HOME="$APP_DIR" npm ci
sudo -u life env HOME="$APP_DIR" npm run build
sudo -u life env HOME="$APP_DIR" npm prune --omit=dev

cat > "$ENV_DIR/life.env" <<EOF
NODE_ENV=production
LIFE_HOST=127.0.0.1
LIFE_PORT=3200
LIFE_DB_PATH=$DATA_DIR/life.db
LIFE_TRUST_PROXY=1
LIFE_SECURE_COOKIES=1
LIFE_TIMEZONE=$LIFE_TIMEZONE
LIFE_SCHEDULER=1
EOF
chown root:life "$ENV_DIR/life.env"
chmod 0640 "$ENV_DIR/life.env"

install -m 0644 "$SCRIPT_DIR/life.service" /etc/systemd/system/life.service
install -m 0755 "$SCRIPT_DIR/backup.sh" /usr/local/bin/life-backup
install -m 0644 "$SCRIPT_DIR/life-backup.service" /etc/systemd/system/life-backup.service
install -m 0644 "$SCRIPT_DIR/life-backup.timer" /etc/systemd/system/life-backup.timer

systemctl daemon-reload
systemctl enable life.service
systemctl enable --now life-backup.timer

if [[ -n "$TAILSCALE_AUTHKEY" ]]; then
  tailscale up --authkey "$TAILSCALE_AUTHKEY" --ssh --hostname "$TAILSCALE_HOSTNAME"
  tailscale serve --bg 3200
else
  echo "Tailscale is not authenticated yet."
  echo "Run: sudo tailscale up --ssh --hostname $TAILSCALE_HOSTNAME"
  echo "Then: sudo tailscale serve --bg 3200"
fi

echo "Bootstrap complete."
echo "Copy the database and key to $DATA_DIR, then start: sudo systemctl start life"
