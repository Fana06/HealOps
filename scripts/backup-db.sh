#!/usr/bin/env bash
set -euo pipefail

BACKUP_DIR="${1:-./backups}"
mkdir -p "$BACKUP_DIR"
TIMESTAMP=$(date +"%Y%m%d_%H%M%S")
OUT_FILE="${BACKUP_DIR}/healops_db_${TIMESTAMP}.sql.gz"

source .env
CONTAINER="${POSTGRES_CONTAINER:-healops-postgres}"

echo "Creating backup from container '${CONTAINER}' -> ${OUT_FILE}"
docker exec -t "$CONTAINER" pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" | gzip > "$OUT_FILE"
echo "Backup complete: ${OUT_FILE}"
