# Production Deployment

## 1. Overview

Accessport Telemetry Analyzer (ATA) is deployed as a containerized,
single-host application on DigitalOcean.

Phase 8 established the restricted production environment. Phase 9 deployed the read-only demonstration and private administrative interface. This guide reflects the current restricted configuration; historical acceptance evidence remains in phase-8-acceptance.md.

Public access is intentionally restricted until the security and public
demonstration requirements of Phase 9 are satisfied.

## 2. Infrastructure Baseline

| Component | Configuration |
|---|---|
| Cloud provider | DigitalOcean |
| Operating system | Ubuntu 24.04 LTS |
| Architecture | AMD64 |
| CPU | 1 vCPU |
| Memory | 2 GB |
| Swap | 2 GB |
| Storage | 50 GB |
| Container runtime | Docker Engine |
| Container orchestration | Docker Compose |
| Reverse proxy | Caddy |
| Database | PostgreSQL 17 |
| Backend | FastAPI |
| Frontend | React and TypeScript |
| TLS provider | Let's Encrypt |
| Deployment domain | ata.bracketsoftware.dev |

The infrastructure is intentionally sized for a low-traffic deployment.
Resource limits are initial engineering estimates rather than
experimentally established capacity limits.

## 3. Deployment Architecture

```text
Authorized Client
       |
       | HTTPS / TCP 443
       v
DigitalOcean Cloud Firewall
       |
       v
Ubuntu Host Firewall (UFW)
       |
       v
Host Caddy Reverse Proxy
       |
       | TLS termination
       | Read-only HTTP boundary (GET/HEAD)
       |
       v
127.0.0.1:8080
       |
       v
Frontend Container
       |
       | Internal application network
       v
FastAPI Backend Container
       |
       | Internal database network
       v
PostgreSQL Container
       |
       v
Persistent PostgreSQL Volume
```

The frontend container is published exclusively through the host loopback
interface. The backend and database containers do not publish host ports.

## 4. Security Boundaries

The restricted production environment implements:

- SSH public-key authentication.
- Disabled root SSH login and SSH password authentication.
- Dedicated administrative user with sudo access.
- Source-restricted cloud firewall rules.
- Host firewall with default-deny incoming traffic.
- HTTPS encryption using publicly trusted certificates.
- External read-only API allowlist and administrative credential stripping.
- Private administrative access via SSH tunneling and server-side bearer-token authorization.
- Private-by-default datalogs and explicitly approved demonstration data.
- Non-root frontend and backend containers.
- Restricted container capabilities.
- Separate application and database networks.
- Dedicated database migration and runtime roles.
- Server-side credential storage.
- Restricted Docker administrative access.

Docker administrative access is treated as root-equivalent. The deployment
does not grant unrestricted Docker socket access to ordinary users.

Docker-published ports may bypass conventional UFW filtering.
Consequently, container port bindings and cloud firewall rules must also
be independently verified.

## 5. Repository Configuration

The production deployment uses the following repository files:

```text
compose.yaml
compose.production.yaml
.env.production.example

infrastructure/
    scripts/
        ata-backup.sh
        ata-monitor.sh
    systemd/
        ata-backup.service
        ata-backup.timer
        ata-monitor.service
        ata-monitor.timer
    config/
        Caddyfile.example
        docker-daemon.json
        90-ata-retention.conf
```

The infrastructure scripts and configuration files were exported from the
verified production environment and checked against their original SHA-256
checksums.

The Caddy configuration is a sanitized template and does not contain
production authentication credentials.

## 6. Server Prerequisites

Before deploying the application:

1. Provision an Ubuntu 24.04 LTS server.
2. Install available operating system security updates.
3. Configure a dedicated administrative account.
4. Configure SSH public-key authentication.
5. Verify administrative access before disabling password authentication.
6. Configure cloud and host firewall restrictions.
7. Install Docker Engine, Docker Compose, and Buildx from the official
Docker repository.
8. Install Caddy from its official package repository.
9. Configure the deployment domain and DNS records.
10. Obtain a publicly trusted TLS certificate.

Verify repository signing keys and package sources against the respective
vendors' current documentation.

Do not expose application services publicly before completing the security
configuration.

## 7. Application Source

The application is deployed under:

```text
/opt/ata
```

A dedicated repository-specific GitHub deploy key provides source access.
The deploy key should have read-only permissions.

Deploy a known, reviewed Git commit rather than an unverified branch
state.

```bash
cd /opt/ata

git rev-parse HEAD
git status --short
```

The application baseline verified during Phase 8 was:

```text
b88b3fd79892dd585dd50ac68f0fb0871591fc55
```

## 8. Production Environment Configuration

Production environment variables are stored in:

```text
/opt/ata/.env.production
```

Use `.env.production.example` as the configuration reference.

Required database credentials include:

- PostgreSQL administrative password.
- Database migration role password.
- Database runtime role password.

Generate three independent cryptographically secure passwords and a separate administrative API token using:

```bash
openssl rand -hex 32
```



Generate and store credentials securely on the production server.
Do not reuse development credentials or expose generated passwords
in logs, screenshots, or source control.

Set `PUBLIC_DEMO_MODE=true` and assign the separately generated token to `ADMIN_API_TOKEN`. The production environment file must have permissions of 600
and remain excluded from Git.

Production settings disable application debugging and SQL
statement logging.

Validate the effective Compose configuration without printing
resolved secrets:

```bash
sudo docker compose \
    --env-file .env.production \
    -f compose.yaml \
    -f compose.production.yaml \
    config --quiet
```


## 9. Container Build and Deployment

Execute the following commands from /opt/ata.

Pull the PostgreSQL image:

```bash
sudo docker compose \
    --env-file .env.production \
    -f compose.yaml \
    -f compose.production.yaml \
    pull db
```

Build application images sequentially to reduce peak resource usage:

```bash
sudo docker compose \
    --env-file .env.production \
    -f compose.yaml \
    -f compose.production.yaml \
    build --pull backend

sudo docker compose \
    --env-file .env.production \
    -f compose.yaml \
    -f compose.production.yaml \
    build --pull frontend
```

Assess resulting images for security vulnerabilities before
deployment. Review high and critical findings and document
unresolved risks.

Image tags are mutable. Record image IDs or digests alongside
the deployed Git commit for reproducibility and rollback.

Start PostgreSQL:

```bash
sudo docker compose \
    --env-file .env.production \
    -f compose.yaml \
    -f compose.production.yaml \
    up -d --no-build --pull never --wait db
```

Execute database provisioning, migration, and privilege assignment:

```bash
sudo docker compose \
    --env-file .env.production \
    -f compose.yaml \
    -f compose.production.yaml \
    up -d --no-build --pull never grant
```

Verify that provisioning, migration, and privilege assignment
containers complete successfully.

Start the application:

```bash
sudo docker compose \
    --env-file .env.production \
    -f compose.yaml \
    -f compose.production.yaml \
    up -d --no-build --pull never --wait
```

Inspect service state:

```bash
sudo docker compose \
    --env-file .env.production \
    -f compose.yaml \
    -f compose.production.yaml \
    ps -a
```

The database, backend, and frontend should be healthy.
The three initialization containers should have exited with code 0.


## 10. Resource Management

The production Compose override establishes the following ceilings:

| Service | Memory | CPU | PID limit |
|---|---:|---:|---:|
| PostgreSQL | 512 MiB | 0.75 | 128 |
| Backend | 768 MiB | 0.75 | 128 |
| Frontend | 128 MiB | 0.25 | 64 |
| Provisioning | 256 MiB | 0.50 | 64 |
| Migration | 256 MiB | 0.50 | 64 |
| Privilege assignment | 256 MiB | 0.50 | 64 |

Additional production settings:

- One Uvicorn worker.
- Uvicorn concurrency limit of 10.
- Database connection pool size of 3.
- Database connection pool overflow limit of 2.
- PostgreSQL shared buffers of 128 MB.
- PostgreSQL work memory of 4 MB.
- PostgreSQL maximum connections of 30.

These limits are resource ceilings, not reservations.

The three long-running containers have a combined memory ceiling
of 1408 MiB. Initialization containers consume additional
resources when running.

CPU ceilings may collectively exceed available host capacity.
PostgreSQL work memory may be allocated multiple times per query.

Comprehensive concurrent-load and capacity testing remain pending.

## 11. Reverse Proxy and HTTPS

The host Caddy instance provides the external HTTPS entry point.

The current Phase 9 configuration (still source-restricted by the firewalls):

- Listens on TCP port 443.
- Supports HTTP/1.1 and HTTP/2.
- Disables the Caddy administration API.
- Disables automatic HTTP redirects.
- Uses explicitly managed Let's Encrypt certificates.
- Accepts only GET and HEAD requests at the external interface.
- Allows only approved datalog read API routes.
- Configures request/header limits and timeouts.
- Removes Authorization headers before proxying.
- Forwards requests to 127.0.0.1:8080.
- Produces structured JSON access logs.

The sanitized configuration template is located at:

    infrastructure/config/Caddyfile.example

Review the deployment hostname and certificate paths before installation. Never commit production secrets or private keys. The former Phase 8 Basic Authentication boundary has been replaced by the Phase 9 read-only interface; administrative access does not traverse the external proxy.

Production file permissions:

| Path | Owner | Mode |
|---|---|---|
| /etc/caddy/Caddyfile | root:caddy | 640 |
| TLS certificate directory | root:caddy | 750 |
| Deployed certificate | root:caddy | 640 |
| Deployed private key | root:caddy | 640 |

Validate the configuration:

```bash
sudo caddy validate \
    --config /etc/caddy/Caddyfile \
    --adapter caddyfile
```

With the administration API disabled, configuration changes
require a controlled service restart.

TLS renewal procedures are documented in operations.md.


## 12. Operational Infrastructure Installation

Review all infrastructure files before installing them as root.

These commands assume the current working directory is /opt/ata
and the reviewed infrastructure files are present.

Create protected backup directories:

```bash
sudo install -d -o root -g root -m 700 \
    /var/backups/ata \
    /var/backups/ata/postgresql
```

Install operational scripts:

```bash
sudo install -o root -g root -m 700 \
    infrastructure/scripts/ata-backup.sh \
    /usr/local/sbin/ata-backup.sh

sudo install -o root -g root -m 700 \
    infrastructure/scripts/ata-monitor.sh \
    /usr/local/sbin/ata-monitor.sh
```

Install systemd service and timer definitions:

```bash
sudo install -o root -g root -m 644 \
    infrastructure/systemd/*.service \
    infrastructure/systemd/*.timer \
    /etc/systemd/system/
```

Validate systemd definitions:

```bash
sudo systemd-analyze verify \
    /etc/systemd/system/ata-backup.service \
    /etc/systemd/system/ata-backup.timer \
    /etc/systemd/system/ata-monitor.service \
    /etc/systemd/system/ata-monitor.timer
```

Reload systemd and enable operational timers:

```bash
sudo systemctl daemon-reload

sudo systemctl enable --now \
    ata-backup.timer \
    ata-monitor.timer
```

Manually verify both operational services:

```bash
sudo systemctl start ata-backup.service
sudo systemctl start ata-monitor.service
```

Review the service results and journal output. Do not accept
the deployment if either service fails.

Review the Docker daemon and journald configuration files
against existing host settings before installation.

Do not blindly overwrite unrelated host configuration.

Docker configuration changes require daemon validation and
controlled application. Existing containers may require
recreation to inherit new logging defaults.

Operational scripts depend on the current Compose project name,
container names, backup directory, and deployment domain.
Review these assumptions when deploying to another environment.


## 13. Deployment Verification

Verify the following before accepting a deployment:

- Docker, containerd, Caddy, and firewall services are active.
- Database, backend, and frontend containers are healthy.
- Database migrations completed successfully.
- Persistent database storage is present.
- Backend and database ports are not publicly published.
- The frontend port is bound to loopback.
- HTTPS certificate validation succeeds.
- From an approved source, HTTPS dashboard and approved datalog reads succeed.
- Private datalog reads return 404 and public mutation requests return 405.
- Administrative access via the private SSH tunnel and valid bearer token succeeds.
- Telemetry ingestion and persistence function correctly.
- Backup and monitoring services execute successfully.
- Operational timers are enabled.
- No unexpected failed systemd services exist.

Useful verification commands:

```bash
sudo docker ps -a
sudo docker stats --no-stream
sudo ss -lntup
sudo ufw status verbose
sudo systemctl --failed
sudo systemctl list-timers --all
```

## 14. Deployment Limitations

The Phase 9 demonstration is deployed and remains restricted; it is not yet approved for unrestricted public access.

Known limitations include:

- Single-host infrastructure without high availability.
- Same-host database backups.
- Manual DNS-based TLS certificate renewal.
- Local monitoring without external alert delivery.
- Unresolved dependency vulnerability findings.
- No comprehensive load testing.
- Manual deployment and rollback procedures.
- Single administrative token rather than a multi-user identity and authorization system.
- No independently reproduced deployment on a second server.

These limitations are tracked in the operational and security
documentation.

## 15. Related Documentation

- [Operational Runbook](operations.md)
- [Phase 8 Acceptance](phase-8-acceptance.md)
- [Security Documentation](security.md)
- [v1.0 release checklist](release-1.0.md)
