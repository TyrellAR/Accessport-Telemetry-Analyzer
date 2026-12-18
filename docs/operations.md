# Production Operational Runbook

## 1. Operational Overview

Accessport Telemetry Analyzer (ATA) operates on a single DigitalOcean Ubuntu host using Docker Compose, PostgreSQL, FastAPI, React and Caddy. The Phase 9 read-only demonstration is deployed under source restrictions; unrestricted public access is not approved.

| Objective | Initial target |
|---|---|
| Recovery point objective (RPO) | 24 hours |
| Recovery time objective (RTO) | 30 minutes |
| Backup frequency | Daily at 03:00 UTC |
| Backup retention | 14 days |
| Monitoring interval | 5 minutes |

These are provisional targets. RPO assumes successful backups; full disaster recovery and RTO have not been validated. Same-host backups do not protect against host loss.

## 2. Routine Health Verification

Unless specified otherwise, execute operational commands on the production server.

```bash
uptime
free -h
df -h /
sudo systemctl --failed
sudo docker ps -a
sudo docker stats --no-stream
systemctl is-active docker containerd caddy ufw ssh.socket
systemctl is-active ata-backup.timer ata-monitor.timer
curl --fail --silent --show-error http://127.0.0.1:8080/healthz
```

Expect `ata-db-1`, `ata-backend-1` and `ata-frontend-1` running and healthy. Provision, migrate and grant containers should have exited with code 0. The frontend health endpoint should return `healthy`.

From an authorized external client:

```bash
curl --silent --show-error --output /dev/null \
    --write-out '%{http_code}\n' https://ata.bracketsoftware.dev/
curl --fail https://ata.bracketsoftware.dev/api/logs
```

The first request should return 200; the second should return only approved demonstration datalogs. Verify the private data and mutation boundaries using the monitoring script. Never disable TLS verification as a routine diagnostic. Use an approved source network.

For private administration, open an SSH tunnel from the administrative workstation (the SSH host alias must already be configured):

```bash
ssh -N -o ExitOnForwardFailure=yes \
    -L 127.0.0.1:8081:127.0.0.1:8080 ata-production-01
```

Open `http://127.0.0.1:8081`, choose **Admin access**, and supply the token securely from the production environment file. Do not expose it in command-line arguments, screenshots or logs. Exit admin mode and close the tunnel when finished.

## 3. Infrastructure Monitoring

The root-owned `/usr/local/sbin/ata-monitor.sh` runs through `ata-monitor.service` and `ata-monitor.timer` approximately every five minutes. Its 17 checks cover required services, disk and memory, container state and OOM status, frontend health, backend readiness, HTTPS read-only access boundaries, backup integrity and freshness, and certificate expiration.

| Metric | Warning | Critical |
|---|---|---|
| Root disk utilization | >=75% | >=90% |
| Available memory | <512 MiB | <256 MiB |
| Backup age | >26 hours | >48 hours |
| TLS expiration | Within 30 days | Within 7 days |

```bash
sudo /usr/local/sbin/ata-monitor.sh
sudo systemctl start ata-monitor.service
sudo journalctl -u ata-monitor.service -n 30 --no-pager
systemctl list-timers ata-monitor.timer --all
```

Healthy and warning results exit 0; critical results exit 1. Review warning messages even when systemd reports success. Monitoring neither performs automatic remediation nor delivers external alerts. The updated HTTPS check expects the dashboard to return 200, a known private datalog to return 404, and a public upload attempt to return 405. If the monitored private record changes, review the test fixture and update the script deliberately.

## 4. Logging and Retention

Docker uses the local logging driver with `max-size=10m` and `max-file=3` per container. Persistent journald uses compression, `SystemMaxUse=200M`, `SystemKeepFree=1G`, `SystemMaxFileSize=25M`, and `MaxRetentionSec=30day`.

```bash
sudo docker logs --tail 100 ata-backend-1
sudo docker logs --tail 100 ata-frontend-1
sudo docker logs --tail 100 ata-db-1
sudo journalctl -u caddy -n 100 --no-pager
sudo journalctl -u docker -n 100 --no-pager
sudo journalctl -u ata-backup.service -n 50 --no-pager
sudo journalctl -u ata-monitor.service -n 50 --no-pager
sudo journalctl --disk-usage
sudo journalctl --list-boots
sudo journalctl -b -1 -p warning --no-pager
```

Caddy authorization headers were verified redacted. Logs may still contain client IPs and request metadata; do not publish raw logs. Retention settings are not absolute total disk usage guarantees. Long-term rotation and expiration have not yet been observed.

## 5. Database Backup Procedures

The root-owned `/usr/local/sbin/ata-backup.sh` uses PostgreSQL custom-format `pg_dump` with compression level 6, a nonblocking lock, temporary archive creation, archive listing validation, SHA-256 sidecars and 14-day retention. The archive and checksum are published by separate renames, not as one atomic pair.

Backups are stored in `/var/backups/ata/postgresql` (root:root, directory mode 700, files mode 600). The timer is persistent and scheduled daily at 03:00 UTC.

```bash
sudo systemctl start ata-backup.service
sudo systemctl show ata-backup.service -p Result -p ExecMainStatus
sudo journalctl -u ata-backup.service -n 30 --no-pager
systemctl list-timers ata-backup.timer --all
sudo ls -lh /var/backups/ata/postgresql
```

Verify a selected archive and its checksum from the backup directory. Replace the example timestamp with the actual filename:

```bash
sudo sh -c 'cd /var/backups/ata/postgresql && sha256sum -c ata-YYYYMMDDTHHMMSSZ.dump.sha256'
```

Manual and systemd-triggered backups succeeded during Phase 8. The first unattended daily run and retention expiration were still pending at acceptance. A checksum verifies integrity, not restorability. Database roles, credentials, host configuration and certificates require separate recovery arrangements. Never commit archives or secrets to Git.

## 6. Database Restoration

### Isolated restore verification

Restore into a disposable PostgreSQL instance, never directly into the live database as a routine test. Use the exact deployed PostgreSQL image ID, an isolated network, a separate volume, and no published ports. Ensure sufficient host memory and disk space before starting.

The following example uses trust authentication only inside a temporary container with networking disabled. Do not reuse this authentication setting in production. Replace the archive filename with the selected verified backup. Run from a Bash shell on the production host.

```bash
archive=/var/backups/ata/postgresql/ata-YYYYMMDDTHHMMSSZ.dump
image=$(sudo docker inspect --format '{{.Image}}' ata-db-1)
sudo sh -c 'cd /var/backups/ata/postgresql && sha256sum -c "$1"' sh "$(basename "$archive").sha256"
```

Proceed only if the checksum passes and the test container name is unused.

```bash
sudo docker run -d --name ata-restore-test --network none \
    --memory 384m --cpus 0.5 --pids-limit 128 --restart no \
    -e POSTGRES_HOST_AUTH_METHOD=trust -e POSTGRES_DB=ata_restore "$image"
sudo docker exec ata-restore-test pg_isready -U postgres -d ata_restore
```

Wait until PostgreSQL is ready. Verify the restore container mounts are separate from production before importing.

```bash
sudo docker inspect --format '{{json .Mounts}}' ata-restore-test
sudo docker inspect --format '{{json .Mounts}}' ata-db-1
sudo cat "$archive" | sudo docker exec -i ata-restore-test \
    pg_restore -U postgres -d ata_restore --no-owner --no-privileges \
    --exit-on-error --single-transaction
```

Use Bash `set -o pipefail` for the import pipeline and require successful completion. Verify the schema revision, row counts, orphan count, logical table hashes and sequence state against the expected backup snapshot. Comparing to live data is valid only if no intervening writes occurred.

```bash
sudo docker exec ata-restore-test psql -X -U postgres -d ata_restore \
    -v ON_ERROR_STOP=1 -c 'SELECT * FROM alembic_version;' \
    -c 'SELECT count(*) FROM datalogs;' \
    -c 'SELECT count(*) FROM telemetry_samples;' \
    -c 'SELECT count(*) FROM telemetry_samples t LEFT JOIN datalogs d ON d.id=t.datalog_id WHERE d.id IS NULL;' \
    -c "SELECT sequencename,last_value,increment_by FROM pg_sequences WHERE schemaname='public';"
```

For full logical comparisons, export each table using PostgreSQL COPY CSV with headers and deterministic ordering (version_num for alembic_version, id for the other tables), then compare SHA-256 hashes. Check sequence `is_called` separately when validating next-ID behavior.

The Phase 8 restore verified revision `443dac179894`, one datalog, 1,902 telemetry samples, zero orphans, matching logical hashes for all three tables and matching sequence last values. The import took approximately 245 ms; this is not a measured disaster recovery time. Ownership and privileges were intentionally excluded from this test.

After verification, remove only the disposable restore container and its anonymous volume:

```bash
sudo docker stop ata-restore-test
sudo docker rm -v ata-restore-test
sudo docker volume ls
sudo docker ps -a
```

### Production recovery

Restrict access and stop application writes. Preserve the damaged database and take a backup if possible. Restore into a separate database or replacement host first. Recreate administrative, migration and runtime roles using securely retained credentials and reviewed provisioning procedures. Restore ownership and grants, verify migration compatibility, data integrity and runtime privileges before switching application traffic. Keep the original volume until recovery is accepted. Never use `docker compose down -v` as a recovery shortcut. Full host-loss recovery has not been rehearsed.

## 7. Service Restart and Recovery

Inspect logs and health before restarting. Restart one affected component at a time and wait for readiness before proceeding.

```bash
sudo docker restart ata-backend-1
sudo docker inspect --format '{{.State.Health.Status}}' ata-backend-1
```

Use the corresponding container name for frontend or database recovery. Database restarts interrupt active connections and should be planned. Verify the frontend health endpoint, approved read API and private administrative boundary, telemetry counts and metrics after each restart. Container health checks do not themselves restart unhealthy containers.

For a planned host reboot, verify SSH socket activation, firewall rules, service enablement, backups and console recovery access first. Reconnect after reboot and repeat health, data integrity, timer and external HTTPS checks. Phase 8 verified individual container restarts and a controlled host reboot without loss of the tested data. Abrupt power loss and concurrent-write recovery were not tested.

## 8. TLS Certificate Renewal

The current Let's Encrypt certificate expires March 17, 2027 at 07:56:12 UTC. Target manual renewal by February 15, 2027. The Certbot timer is enabled, but manual DNS-01 renewal has no automation hook and is not unattended.

```bash
sudo certbot certificates
sudo openssl x509 -in /etc/caddy/tls/ata.bracketsoftware.dev/fullchain.pem -noout -dates -subject
```

When eligible, request renewal:

```bash
sudo certbot certonly --manual --preferred-challenges dns -d ata.bracketsoftware.dev
```

Publish the requested TXT record at `_acme-challenge.ata.bracketsoftware.dev`, verify authoritative DNS propagation, and complete the challenge. Verify the new certificate hostname, validity, chain and matching private key before deployment. Securely back up the currently deployed pair in a root-only directory. Install the new pair:

```bash
sudo install -o root -g caddy -m 640 \
    /etc/letsencrypt/live/ata.bracketsoftware.dev/fullchain.pem \
    /etc/caddy/tls/ata.bracketsoftware.dev/fullchain.pem
sudo install -o root -g caddy -m 640 \
    /etc/letsencrypt/live/ata.bracketsoftware.dev/privkey.pem \
    /etc/caddy/tls/ata.bracketsoftware.dev/privkey.pem
sudo caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile
```

Only after successful validation, restart Caddy (`sudo systemctl restart caddy`), because its administration API is disabled. Verify external TLS and the read-only application boundary. If validation or restart fails, restore the previous matching certificate/key pair and validate before restarting. Remove only the temporary challenge TXT record when no longer needed. Keep private keys restricted; never publish them. Renewal itself has not yet been exercised.

## 9. Application Updates

Use a planned maintenance window. Review CI results, security findings and migration compatibility. Record the current Git commit, image IDs, configuration and database revision. Preserve old images with unique rollback tags or secure exports before building new images under mutable tags. Verify a fresh backup and restrict writes during schema changes.

From `/opt/ata`, fetch using the dedicated deploy key, review the target commit and check out the reviewed revision. Validate Compose configuration with `config --quiet` and the production env file. Build backend and frontend sequentially, scan resulting images, and review findings. Follow the provisioning/migration/grant dependency chain in [deployment.md](deployment.md), ensuring initialization containers actually run when required and exit successfully. Stop application writes before incompatible migrations. Do not assume an existing exited initialization container has rerun.

Verify health, external TLS and read-only authorization, private ingestion, pagination, metrics, deletion controls, resource usage and monitoring. Record the accepted release commit and exact image IDs. Do not prune rollback images or remove volumes during an update. Never print resolved Compose secrets.

## 10. Deployment Rollback

If an update fails, restrict access, stop writes, capture relevant logs and identify whether schema or data changed. Restore the previously reviewed source/configuration and exact preserved application images using rollback tags or an explicit Compose override. Validate the effective configuration before starting services.

Application-only rollback is appropriate only when the previous application is compatible with the current schema and data. Do not blindly run Alembic downgrade or restore an old database over newer writes. If database recovery is necessary, preserve the current state and follow Section 6 using an isolated verified restore; assess data loss and obtain approval before switching. Verify all health and data acceptance checks before reopening access. A complete release rollback has not yet been rehearsed.

## 11. Incident Response

Record the UTC time, symptoms, affected components and recent changes. Inspect systemd, container and Caddy logs, disk, memory, container health and backup state. Preserve evidence before destructive actions. For suspected unauthorized access, restrict the cloud firewall and application entry point, retain logs securely, assess scope and rotate affected credentials from a trusted environment. Do not publish sensitive evidence.

For resource exhaustion, restrict traffic, identify the responsible process or container, and avoid indiscriminate pruning. For failed backups, check disk capacity, database health, permissions and journal errors; run a manual backup after remediation and verify its checksum. For certificate failures, inspect expiration, DNS and certificate/key deployment. For database failures, prioritize preservation and isolated recovery over repeated restarts.

Document the root cause, remediation, verification and preventive follow-up. Escalate unresolved security findings before public release.

## 12. Operational Limitations

- Single host; no high availability or offsite backups.
- Recovery objectives are provisional; full disaster recovery and release rollback are untested.
- Manual DNS-based TLS renewal; no external alert delivery.
- Daily unattended backup execution has since been observed; long-term retention remains unverified.
- No comprehensive load, concurrency or abrupt-power-loss testing.
- Unresolved dependency vulnerabilities; restricted access only.
- Single administrative token; no multi-user account or tenant isolation model.
- Root-owned operational scripts depend on fixed container names and deployment domain.

See [deployment.md](deployment.md), [security.md](security.md), [phase-8-acceptance.md](phase-8-acceptance.md) and [release-1.0.md](release-1.0.md). Reassess these limitations before opening public access.
