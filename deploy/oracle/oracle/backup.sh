#!/usr/bin/env bash
set -euo pipefail

DATA_DIR="/var/lib/life"
BACKUP_DIR="/var/backups/life"
STAMP="$(date +%Y%m%d-%H%M%S)"
DB="$BACKUP_DIR/life-$STAMP.db"
KEY="$BACKUP_DIR/life-$STAMP.key"

[[ -f "$DATA_DIR/life.db" ]] || exit 0
[[ -f "$DATA_DIR/.life-encryption-key" ]] || exit 0

install -d -o life -g life -m 0700 "$BACKUP_DIR"
sudo -u life sqlite3 "$DATA_DIR/life.db" ".backup '$DB'"
cp "$DATA_DIR/.life-encryption-key" "$KEY"
chown life:life "$DB" "$KEY"
chmod 0600 "$DB" "$KEY"
find "$BACKUP_DIR" -type f -mtime +14 -delete

echo "Life backup created: $DB"
