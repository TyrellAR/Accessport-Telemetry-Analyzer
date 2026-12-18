#!/usr/bin/env bash

set -uo pipefail

export PATH=/usr/sbin:/usr/bin:/sbin:/bin
export LC_ALL=C

BACKUP_DIR="/var/backups/ata/postgresql"
TLS_CERT="/etc/caddy/tls/ata.bracketsoftware.dev/fullchain.pem"

PASS_COUNT=0
WARN_COUNT=0
FAIL_COUNT=0

pass() {
    printf 'PASS: %s\n' "$*"
    PASS_COUNT=$((PASS_COUNT + 1))
}

warn() {
    printf 'WARN: %s\n' "$*"
    WARN_COUNT=$((WARN_COUNT + 1))
}

fail() {
    printf 'FAIL: %s\n' "$*"
    FAIL_COUNT=$((FAIL_COUNT + 1))
}

echo "=== ATA Production Monitoring ==="
date -u

# Infrastructure services

echo "=== Infrastructure Services ==="

for service in docker containerd caddy ufw ssh.socket ata-backup.timer; do
    if systemctl is-active --quiet "$service"; then
        pass "$service is active"
    else
        fail "$service is inactive"
    fi
done

# Host disk utilization

echo "=== Host Resources ==="

disk=$(df -P / | awk 'NR==2 {gsub(/%/,"",$5); print $5}')

if [[ ! "$disk" =~ ^[0-9]+$ ]]; then
    fail "Unable to determine disk utilization"
elif (( disk >= 90 )); then
    fail "Root disk utilization: ${disk}%"
elif (( disk >= 75 )); then
    warn "Root disk utilization: ${disk}%"
else
    pass "Root disk utilization: ${disk}%"
fi

# Available host memory

memory=$(awk '/^MemAvailable:/ {print int($2/1024)}' /proc/meminfo)

if [[ ! "$memory" =~ ^[0-9]+$ ]]; then
    fail "Unable to determine available memory"
elif (( memory < 256 )); then
    fail "Available memory: ${memory} MiB"
elif (( memory < 512 )); then
    warn "Available memory: ${memory} MiB"
else
    pass "Available memory: ${memory} MiB"
fi

# Production container health

echo "=== Container Health ==="

for container in ata-frontend-1 ata-backend-1 ata-db-1; do

    state=$(timeout 10s docker inspect \
        --format '{{.State.Running}} {{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}} {{.State.OOMKilled}}' \
        "$container" 2>/dev/null)

    if [[ "$state" == "true healthy false" ]]; then
        pass "$container is healthy"
    elif [[ "$state" == "true starting false" ]]; then
        warn "$container is starting"
    else
        fail "$container state: ${state:-unavailable}"
    fi

done

# Application health and database readiness

echo "=== Application Health ==="

if response=$(curl --noproxy '*' -fsS --max-time 10 \
    http://127.0.0.1:8080/healthz) &&
    [[ "$response" == "healthy" ]]; then

    pass "Frontend health endpoint"

else
    fail "Frontend health endpoint"
fi

if timeout 10s docker exec ata-backend-1 python -c \
    'import json, urllib.request; response = json.load(urllib.request.urlopen("http://127.0.0.1:8000/ready", timeout=5)); raise SystemExit(0 if response.get("status") == "ready" else 1)' \
    >/dev/null 2>&1; then

    pass "Backend database readiness"

else
    fail "Backend database readiness"
fi

# HTTPS public demonstration boundary

https_status() {
    curl --noproxy '*' -sS --max-time 10 \
        --resolve ata.bracketsoftware.dev:443:127.0.0.1 \
        -o /dev/null -w '%{http_code}' \
        "$@"
}

if [[ "$(https_status https://ata.bracketsoftware.dev/)" == "200" ]] &&
   [[ "$(https_status https://ata.bracketsoftware.dev/api/logs/1)" == "404" ]] &&
   [[ "$(https_status -X POST https://ata.bracketsoftware.dev/api/logs/upload)" == "405" ]]; then
    pass "HTTPS certificate and public access boundary"
else
    fail "HTTPS public access boundary"
fi

# Database backup freshness and integrity

echo "=== Database Backups ==="

latest=$(find "$BACKUP_DIR" -maxdepth 1 \
    -type f -name 'ata-*.dump' \
    -printf '%T@ %f\n' | sort -nr | sed -n '1p')

if [[ -z "$latest" ]]; then

    fail "No database backup found"

else

    archive="${latest#* }"

    if [[ "$archive" =~ ^ata-[0-9]{8}T[0-9]{6}Z\.dump$ ]] &&
        [[ -s "$BACKUP_DIR/$archive" ]] &&
        [[ -f "$BACKUP_DIR/$archive.sha256" ]] &&
        (
            cd "$BACKUP_DIR" &&
            sha256sum --status -c "$archive.sha256"
        ); then

        pass "Latest backup checksum verified"

    else
        fail "Latest backup integrity verification failed"
    fi

    if modified=$(stat -c '%Y' "$BACKUP_DIR/$archive"); then

        age=$(( $(date +%s) - modified ))

        if (( age < 0 )); then
            fail "Backup timestamp is in the future"
        elif (( age > 172800 )); then
            fail "Backup age: $((age / 3600)) hours"
        elif (( age > 93600 )); then
            warn "Backup age: $((age / 3600)) hours"
        else
            pass "Backup age: $((age / 3600)) hours"
        fi

    else
        fail "Unable to determine backup age"
    fi

fi

# TLS certificate expiration

echo "=== TLS Certificate ==="

if ! openssl x509 -in "$TLS_CERT" \
    -noout -checkend 604800 >/dev/null 2>&1; then

    fail "TLS certificate expires within 7 days or is invalid"

elif ! openssl x509 -in "$TLS_CERT" \
    -noout -checkend 2592000 >/dev/null 2>&1; then

    warn "TLS certificate expires within 30 days"

else
    pass "TLS certificate valid for more than 30 days"
fi

# Aggregate results

echo "=== Monitoring Summary ==="
printf 'Passed:   %d\n' "$PASS_COUNT"
printf 'Warnings: %d\n' "$WARN_COUNT"
printf 'Failures: %d\n' "$FAIL_COUNT"

if (( FAIL_COUNT > 0 )); then
    echo "Overall status: CRITICAL"
    exit 1
elif (( WARN_COUNT > 0 )); then
    echo "Overall status: WARNING"
    exit 0
else
    echo "Overall status: HEALTHY"
    exit 0
fi
