#!/usr/bin/env bash

set -Eeuo pipefail
umask 077

BACKUP_DIR="/var/backups/ata/postgresql"
RETENTION_DAYS=14


exec 9>"$BACKUP_DIR/.backup.lock"

if ! flock -n 9; then
    echo "ERROR: Another backup is already running."
    exit 1
fi

TIMESTAMP=$(date -u +%Y%m%dT%H%M%SZ)
BACKUP_NAME="ata-${TIMESTAMP}.dump"
BACKUP_FILE="$BACKUP_DIR/$BACKUP_NAME"

TEMP_FILE=$(mktemp "$BACKUP_DIR/.ata-backup.XXXXXXXX")
TEMP_CHECKSUM="${TEMP_FILE}.sha256"

cleanup() {
    rm -f -- "$TEMP_FILE" "$TEMP_CHECKSUM"
}

trap cleanup EXIT

echo "=== ATA PostgreSQL Backup ==="
echo "Started: $(date -u)"

echo "Creating database archive..."

/usr/bin/docker exec -i ata-db-1 sh -ec '
    pg_dump \
        --username="$POSTGRES_USER" \
        --dbname="$POSTGRES_DB" \
        --format=custom \
        --compress=6
' > "$TEMP_FILE"

test -s "$TEMP_FILE"

echo "Validating archive structure..."

/usr/bin/docker exec -i ata-db-1 \
    pg_restore --list \
    < "$TEMP_FILE" > /dev/null

echo "Generating checksum..."

CHECKSUM=$(sha256sum "$TEMP_FILE" | awk '{print $1}')

printf '%s  %s\n' \
    "$CHECKSUM" \
    "$BACKUP_NAME" > "$TEMP_CHECKSUM"

mv -- "$TEMP_FILE" "$BACKUP_FILE"
mv -- "$TEMP_CHECKSUM" "${BACKUP_FILE}.sha256"

echo "Verifying published backup..."

(
    cd "$BACKUP_DIR"
    sha256sum -c "${BACKUP_NAME}.sha256"
)

echo "Applying backup retention policy..."

find "$BACKUP_DIR" \
    -maxdepth 1 \
    -type f \
    \( -name 'ata-*.dump' -o -name 'ata-*.dump.sha256' \) \
    -mmin "+$((RETENTION_DAYS * 1440))" \
    -print \
    -delete

echo "=== Backup Complete ==="

stat --printf='Archive: %n\nSize: %s bytes\nPermissions: %a\nOwner: %U:%G\n' \
    "$BACKUP_FILE"

echo "Completed: $(date -u)"
