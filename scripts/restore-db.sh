#!/usr/bin/env bash
set -euo pipefail

if [ $# -lt 1 ]; then
  echo "Usage: $0 <backup_file.sql.gz>"
  exit 1
fi

BACKUP_FILE="$1"
source .env
CONTAINER="${POSTGRES_CONTAINER:-healops-postgres}"

echo "Restoring '${BACKUP_FILE}' into database '${POSTGRES_DB}' in container '${CONTAINER}'..."
gunzip -c "$BACKUP_FILE" | docker exec -i "$CONTAINER" psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"
echo "Restore complete."
