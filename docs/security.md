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

## 9. Phase 8 Production Security Assessment

Assessment date: December 17, 2026. This section supplements the historical local assessment above; it does not supersede its recorded scan counts.

### Production security controls

- Ubuntu 24.04 LTS with a dedicated sudo administrator, locked root password, public-key SSH authentication, and disabled root and password SSH login.
- Source-restricted DigitalOcean firewall and default-deny UFW inbound policy. HTTPS and SSH are restricted at the cloud boundary. Docker-published ports require independent verification because they can bypass ordinary UFW filtering.
- Docker socket access restricted to privileged administrators; Docker access is root-equivalent.
- Backend and PostgreSQL have no published host ports; frontend is published only on loopback. Application and database networks are separated.
- Non-root application containers, dropped capabilities, no-new-privileges, resource ceilings and health checks.
- Three independently generated database credentials stored in a Git-ignored server environment file with mode 600. Runtime credentials are distinct from provisioning and migration credentials.
- Host Caddy terminates trusted HTTPS, requires Basic Authentication, strips Authorization before forwarding, disables its administration API, and serves HTTP/1.1 and HTTP/2 over TCP 443.
- Application upload limit of 10 MiB, frontend proxy request limit of 11 MiB, one backend worker and concurrency limit of 10. These are not substitutes for abuse prevention or load testing.
- Cloud-init sensitive metadata access was restricted and the administrative password rotated. Historical exposure cannot be conclusively excluded.

### Production vulnerability scan snapshot

Trivy 0.77.0 assessed the deployed images and host Caddy executable. Counts are scanner findings, not unique CVEs or demonstrated exploitability.

| Component | High | Critical | Findings with listed fixes |
|---|---:|---:|---:|
| Backend operating system | 49 | 0 | 0 |
| Backend Python dependencies | 0 | 0 | 0 |
| Frontend operating system | 0 | 0 | 0 |
| Container Caddy executable | 11 | 0 | 10 |
| PostgreSQL operating system | 73 | 1 | 2 |
| PostgreSQL gosu executable | 30 | 1 | 31 |
| Host Caddy executable | 11 | 0 | 10 |
| Total | 174 | 2 | 53 |

Of 176 findings, 123 had no listed fix. A listed fix does not establish availability in an official supported image or package. Host Caddy 2.11.9 was the installed and candidate package at the time of review. No subsequent remediation is claimed here. Raw scan reports remain protected on the server.

### Production residual risk decisions

| Risk | Phase 8 status | Required follow-up |
|---|---|---|
| SEC-001: PostgreSQL libxml2, CVE-2026-6653 | Open; restricted production only | Review patched official PostgreSQL images and XML code-path exposure |
| SEC-002: PostgreSQL gosu, CVE-2025-68121 | Open; restricted production only | Review patched gosu in official PostgreSQL images |
| SEC-003: Caddy compiled dependencies | Open; restricted production only | Prioritize host Caddy and container Caddy updates and rescanning |
| SEC-004: Other OS and binary findings | Open; restricted production only | Review vendor fixes, rebuild and rescan |

Host Caddy is the highest-priority review target because it processes network traffic before authentication. Findings involving HTTP header parsing, multipart parsing and resource consumption warrant particular attention. Updating host Go alone does not replace compiled dependencies in Caddy. Reachability assessments are preliminary; no exploit testing or source-level proof of non-reachability was performed.

The operator accepted residual risks for restricted personal development and testing only. This acceptance does not extend to anonymous public access.

## 10. Operational Security and Recovery

- Daily PostgreSQL logical backups are scheduled for 03:00 UTC with 14-day retention, protected root-owned directories and files, and SHA-256 verification.
- An independent network-isolated PostgreSQL restore was completed; all three logical table checksums matched production, along with row counts and sequence values. Role definitions and privileges were excluded from this restore test.
- Controlled container restarts and a host reboot preserved data and restored service health.
- Docker local logging uses 10 MB files and three files per container. Persistent journald is configured for 200 MB maximum use and 30-day retention. Actual long-term expiration has not been observed.
- A systemd monitoring timer runs approximately every five minutes. Seventeen checks passed; warning and critical disk thresholds were tested using temporary script copies. Monitoring is local and does not deliver external alerts or automatically remediate failures.
- The first unattended daily backup had not yet been observed at the Phase 8 documentation checkpoint. Manual service execution and isolated restore were verified.
- Backups remain on the same host; they are not protection against total host loss. Full disaster recovery and recovery-time objectives remain unverified.
- TLS uses a manually renewed Let's Encrypt DNS-01 certificate expiring March 17, 2027 at 07:56:12 UTC. Target renewal is February 15, 2027. The enabled Certbot timer does not automate the manual DNS challenge. Monitoring checks certificate expiry.

## 11. Phase 9 Public Release Security Gate

Public recruiter-facing access is not approved by Phase 8 acceptance. The intended public demo is read-only, with curated non-sensitive sample telemetry and interactive visualization. Anonymous uploads and deletions must not be permitted.

Before widening network access:

1. Reassess and remediate supported high and critical vulnerability fixes, prioritizing the pre-authentication host proxy. Document any remaining risk decisions for the public exposure model.
2. Enforce server-side authorization for mutations and administrative operations. Hiding frontend controls alone is insufficient.
3. Restrict public data access to approved demonstration records and review API documentation exposure.
4. Implement and test appropriate rate limiting, request bounds and resource-abuse controls. Review the cost of password verification and pre-authentication traffic handling.
5. Test anonymous read-only access and denial of unauthorized upload, deletion and administrative operations, including direct API requests.
6. Verify external network exposure, TLS, response headers, service health, monitoring expectations and recovery readiness after access-control changes.
7. Review public documentation and sample data for credentials, private information and sensitive operational details.

The Phase 9 monitoring update now verifies the HTTPS read-only boundary rather than the former Phase 8 HTTP 401 check. See the acceptance results below; the final public-exposure decision remains open.

## 12. Related Documentation

- [Production Deployment](deployment.md)
- [Operational Runbook](operations.md)
- [Phase 8 Acceptance](phase-8-acceptance.md)

## Phase 9 restricted demonstration security assessment

Assessment date: December 18, 2026.

### Verified controls

- Read-only public HTTPS interface.
- Explicit public API route allowlist.
- Administrative authorization stripped at the public proxy.
- Private datalogs excluded from anonymous access.
- Administrative access through an SSH tunnel and bearer token.
- Request timeouts, header limits and application rate limiting.
- Restricted database privileges and internal networking.
- Container resource limits and health monitoring.
- Verified database backup integrity.

### Acceptance results

- Backend tests: 186 passed.
- Frontend tests: 163 passed.
- HTTPS acceptance tests: 13 passed.
- Administrative access-control tests: 3 passed.
- Infrastructure monitoring: 17 passed.
- Desktop and mobile visual acceptance completed.

### Residual risks

The final scans reported 174 high and 2 critical findings
across the host Caddy and container scans. These counts
include repeated findings across components.

Compensating controls reduce exposure but do not remediate
the underlying vulnerabilities. Comprehensive vulnerability
reachability analysis and load testing remain incomplete.

HTTP/1.1 request-body rejection was verified. HTTP/2 body
handling returned HTTP 200 in an alternative framing test;
upstream body removal was not independently verified.

Public firewall activation remains subject to explicit
residual-risk acceptance. Upstream security updates must
continue to be monitored and applied as appropriate.
