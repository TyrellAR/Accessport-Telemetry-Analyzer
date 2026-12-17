# Security Architecture and Vulnerability Management

## 1. Overview

Accessport Telemetry Analyzer (ATA) implements a defense-in-depth security architecture designed to reduce application, database, container, and infrastructure exposure.

This document establishes the security baseline for ATA V1 and records known limitations and residual risks.

## 2. Security Architecture

### Database Security

PostgreSQL uses three separate database identities:

| Role | Responsibility |
|---|---|
| `ata` | Database administration and role provisioning |
| `ata_migrator` | Schema ownership and Alembic migrations |
| `ata_runtime` | Application-level database operations |

The application runtime role is restricted to the permissions required for normal application functionality.

Runtime permissions include:

- SELECT, INSERT, and DELETE on application tables.
- USAGE on application schema sequences.
- CONNECT to the application database.

The runtime role cannot modify database schemas, create roles, truncate application tables, update telemetry records, or access Alembic migration records.

### Container Security

The backend and frontend containers implement:

- Non-root execution using UID and GID 10001.
- Dropped Linux capabilities.
- No-new-privileges enforcement.
- Multi-stage production image builds.
- Container health checks.
- Reduced production dependency footprint.

### Network Security

Docker Compose separates application and database communication through dedicated networks.

The database network is internal. PostgreSQL and the backend do not publish host ports.

The frontend is the application entry point and is bound to the host loopback interface for local deployment.

### Credential Management

Database administrator, migration, and runtime credentials are distinct.

Credentials are generated using a cryptographically secure random number generator and stored in a Git-ignored environment file with restricted filesystem permissions.

The application runtime container does not receive administrator or migration credentials.

Environment-based credential injection is suitable for the current local deployment but does not provide the protections of a dedicated production secrets manager.

### HTTP Security

Caddy provides same-origin API proxying and static frontend delivery.

Normal application responses include:

- X-Content-Type-Options
- X-Frame-Options
- Referrer-Policy
- Permissions-Policy

Server identification headers are removed from verified responses.

Application and reverse-proxy request size limits provide layered protection against oversized uploads.

The application enforces a 10 MiB CSV upload limit. The reverse proxy enforces an 11 MiB request body limit to accommodate multipart request overhead.

## 3. Availability and Data Protection

ATA implements:

- Application liveness and database readiness endpoints.
- Database connection timeouts and connection pool validation.
- Controlled database migration execution.
- Persistent PostgreSQL storage.
- Logical database backup and restoration procedures.
- Transaction rollback during failed ingestion operations.

Database outage recovery and isolated backup restoration have been tested.

## 4. Vulnerability Assessment

Assessment date: December 16–17, 2026.

Security assessment tools:

- pip-audit
- npm audit
- Trivy 0.77.0

Following dependency and operating system remediation, container image scanning reported:

| Component | High | Critical |
|---|---:|---:|
| Backend operating system | 49 | 0 |
| Backend Python dependencies | 0 | 0 |
| Frontend operating system | 0 | 0 |
| Caddy executable | 10 | 0 |
| PostgreSQL operating system | 73 | 1 |
| PostgreSQL gosu executable | 30 | 1 |
| Total | 162 | 2 |

These counts represent scanner findings rather than unique vulnerabilities or confirmed exploitable application paths.

Of the 164 remaining findings, 42 have a fix version listed and 122 do not. A listed fix does not necessarily indicate that a patched official container image is available.

The assessment is a point-in-time snapshot and does not guarantee the absence of other vulnerabilities.

## 5. Residual Risk Register

### SEC-001: PostgreSQL libxml2

- Identifier: CVE-2026-6653
- Scanner severity: Critical
- Status: Open; temporarily accepted for isolated local development.
- Description: Memory safety vulnerability associated with XML parsing.
- Mitigations: Internal database networking, restricted database access, and CSV-focused application functionality.
- Limitation: Vulnerable code-path reachability has not been conclusively established.
- Remediation: Monitor Debian security updates and official PostgreSQL image releases.
- Reference: https://security-tracker.debian.org/tracker/CVE-2026-6653

### SEC-002: PostgreSQL gosu

- Identifier: CVE-2025-68121
- Scanner severity: Critical
- Status: Open; temporarily accepted for isolated local development.
- Description: Go TLS session resumption and certificate validation vulnerability.
- Mitigations: gosu is used for process privilege switching rather than application-level network communication.
- Limitation: Absence of a reachable vulnerable TLS code path has not been conclusively verified.
- Remediation: Monitor updated official PostgreSQL images containing a patched gosu executable.
- Reference: https://github.com/golang/go/issues/77113

### SEC-003: Caddy Compiled Dependencies

- Scanner severity: High
- Status: Open.
- Description: Vulnerabilities in dependencies compiled into the Caddy executable.
- Remediation: Upgrade to an appropriate patched official Caddy image when available.
- Limitation: Operating system package upgrades do not replace compiled Go dependencies.

### SEC-004: Remaining Operating System and Binary Findings

- Scanner severity: High
- Status: Open.
- Remediation: Review vendor advisories, apply supported updates, and periodically rebuild and rescan production images.

## 6. Production Deployment Requirements

Before exposing ATA to the internet:

- Configure HTTPS.
- Establish authentication or restrict access to the demonstration environment.
- Prevent unauthorized upload and deletion operations.
- Reassess outstanding critical and high-severity findings.
- Apply available supported security patches.
- Establish production credential management.
- Configure appropriate resource limits and abuse protection.
- Establish backup scheduling and recovery procedures.
- Verify deployed service health and network exposure.

Local security hardening does not constitute authorization for unrestricted public deployment.

## 7. Known Limitations

- Environment variables remain accessible to sufficiently privileged Docker host users.
- Completed provisioning containers may retain administrative environment variables.
- Database readiness checks establish connectivity but do not verify complete schema integrity.
- Container health checks do not independently guarantee automatic recovery.
- Some proxy-generated error responses may not contain all normal response security headers.
- The local Docker Engine and host operating system require independent security maintenance.
- Vulnerability scanning does not replace penetration testing or application-level security review.

## 8. Security Maintenance Policy

Production images and dependencies should be reviewed:

- Before each production release.
- Following significant security advisories.
- At regular intervals after deployment.

Security findings should be evaluated according to severity, exploitability, application exposure, available remediation, and operational impact.

Unresolved findings must remain documented until remediated or explicitly accepted for the intended deployment environment.