# Phase 8 — Production Deployment Acceptance

**Application:** Accessport Telemetry Analyzer (ATA)\
**Validation date:** December 17, 2026\
**Application baseline:** `b88b3fd79892dd585dd50ac68f0fb0871591fc55`\
**Release scope:** Restricted production environment; not an unrestricted public release.

## 1. Acceptance Scope

Phase 8 establishes a single-host production deployment, validates application behavior and data integrity, and introduces operational recovery controls. This report records observed results from the deployment session, not a certification or independent security audit. Final documentation review and Phase 8 acceptance testing have been completed for the restricted production scope.

## 2. Infrastructure and Deployment

| Control | Observed result |
|---|---|
| Host | Ubuntu 24.04 LTS, AMD64, 1 vCPU, 2 GB RAM, 2 GB swap, 50 GB storage |
| SSH | Public-key authentication; root login and password authentication disabled |
| Network | Source-restricted cloud firewall, default-deny UFW, HTTPS TCP 443 |
| Docker | Engine 29.10.2; Compose 5.8.1; restricted administrative access |
| Application | Three healthy long-running containers; three initialization containers exited 0 |
| Port exposure | Frontend bound to loopback 8080; no published backend or database ports |
| Database | PostgreSQL 17.12; persistent volume; separate migration and runtime roles |
| Schema | Alembic revision `443dac179894` |
| TLS | Publicly trusted Let's Encrypt certificate; hostname verification successful |
| Access | Reverse-proxy Basic Authentication and source restrictions |

The restricted HTTPS endpoint was verified from an authorized external client. Independent testing from an unapproved network was not completed. Docker port bindings were checked separately from UFW because Docker can bypass ordinary host firewall filtering.

## 3. Application Acceptance

| Test | Observed result |
|---|---|
| Frontend and API connectivity | Successful authenticated requests |
| Valid CSV ingestion | `datalog57.csv` uploaded successfully |
| Metadata | Accessport model, firmware, vehicle and tune metadata matched sample |
| Persistence | One datalog and 1,902 telemetry samples |
| Time range | 0–129.536 seconds |
| Pagination | Six cases passed; chronological sample retrieval |
| Metrics | All 12 aggregate values matched independent PostgreSQL calculations |
| Dashboard | Eight visual and interaction checks passed |
| Invalid requests | Nine negative cases accepted as passing |
| Authentication | Eight unauthenticated HTTPS requests returned 401 |
| Deletion | Unauthorized deletion rejected; authorized disposable log deletion succeeded |
| Referential integrity | Zero orphan samples; original datalog preserved |

Negative tests included unsupported extension, empty or invalid CSV, missing columns, oversized uploads, missing records and invalid pagination. The oversized requests returned 413; the exact enforcing layer was not independently established. The uploaded byte stream was not separately captured, although local and server reference sample checksums matched.

## 4. Telemetry Integrity Evidence

| Metric | Minimum | Maximum | Mean |
|---|---:|---:|---:|
| Boost | -12.44 | 1.63 | -7.226424815983163 |
| RPM | 467 | 2955 | 1236.9016824395374 |
| AFR | 11.97 | 22.2 | 14.95045215562567 |
| Coolant temperature | 192.2 | 194 | 192.57476340694436 |

All four metric series contained 1,902 non-null values. All 1,902 timestamps matched the independently parsed reference CSV. The source file uses a Windows-1252-compatible encoding and contains metadata in the final header field.

## 5. Backup and Restore Acceptance

- Daily PostgreSQL custom-format backups configured for 03:00 UTC, with 14-day retention.
- Root-owned backup directory (0700), archives and checksum sidecars (0600).
- Two manual backup executions succeeded; both archives were 63,516 bytes and passed checksum verification.
- An independent PostgreSQL container with no network access restored the latest archive successfully.
- The restored database contained the expected migration revision, one datalog, 1,902 samples and zero orphans.
- All three logical table checksums matched production, and sequence last values and increments matched.
- The temporary restore container and its separate storage were removed; production storage remained intact.

| Table | SHA-256 of ordered logical CSV export |
|---|---|
| alembic_version | `8154bceb7c071ff67e76af24e89544f5fcdbb7bf211a88c1304c2efcad2a4906` |
| datalogs | `8f4232968990eeab4d93d9a118cb3a77bd2eaf02d5a11d1932143fcebe6ced49` |
| telemetry_samples | `9c48f14f7ecd9de2b387cfd25a35dbd2e1898421bc6db85beb7eb1d3ebe29399` |

The isolated restore used `--no-owner --no-privileges`; role and grant reconstruction, all schema constraints, and sequence `is_called` state were not independently verified. The approximately 0.245-second archive import is not an end-to-end recovery time measurement. Backups remain on the same host. The first unattended daily backup and long-term retention behavior were pending at the validation cutoff.

## 6. Restart and Recovery Acceptance

Individual backend, database and frontend restarts succeeded. The original telemetry and aggregate metrics remained unchanged. A controlled host reboot also succeeded: SSH access returned, firewall rules persisted, infrastructure services resumed, all three application containers became healthy, and the backup timer remained active.

After reboot, all three logical table checksums matched the pre-restart baseline. Both backup checksums passed again. Authenticated external HTTPS access succeeded. No failed systemd units were observed during the final recovery checks.

Abrupt power loss, concurrent-write recovery, and complete host-loss recovery were not tested.

## 7. Logging and Monitoring

Docker local logging was verified on all six containers, with a configured maximum file size of 10 MB and three files per container. Persistent journald configuration sets SystemMaxUse=200M, SystemKeepFree=1G, SystemMaxFileSize=25M and MaxRetentionSec=30day. Logs remained accessible across reboot. Actual long-term expiration and rotation were not tested.

The native systemd monitoring timer runs approximately every five minutes. All 17 checks passed during manual and timer-triggered execution. Controlled disk-threshold simulation using temporary script copies produced the expected warning at 80% (exit 0) and critical result at 95% (exit 1). The production monitoring script was unchanged.

Monitoring covers infrastructure services, disk, memory, container state, application readiness, HTTPS, backup freshness and integrity, and certificate expiry. It provides local journal reporting, not external alerts or automatic remediation.

## 8. Resource Observations

At final application acceptance, the three running containers consumed approximately 210 MiB combined. Host memory availability was approximately 1.2 GiB, swap usage approximately 1 MiB, and root filesystem utilization 20%. No container OOM termination or kernel OOM event was observed in the checked application acceptance interval.

These are point-in-time observations under restricted usage, not throughput or capacity benchmarks. Production resource ceilings remain provisional. Comprehensive concurrent-load testing is deferred.

## 9. Security Findings and Release Restrictions

Production image and host Caddy vulnerability scans recorded the following high and critical findings:

| Artifact | High | Critical | Findings with listed fixes |
|---|---:|---:|---:|
| Backend image | 49 | 0 | 0 |
| Frontend image | 11 | 0 | 10 |
| PostgreSQL image | 103 | 2 | 33 |
| Host Caddy binary | 11 | 0 | 10 |
| Total | 174 | 2 | 53 |

Counts are scanner findings, not unique vulnerabilities or confirmed exploitable paths. Findings include PostgreSQL image libxml2 and gosu dependencies and compiled Caddy dependencies. The host Caddy package was current at the time of review, but this did not resolve all compiled dependency findings. No comprehensive exploitability assessment or penetration test was performed.

The accepted scope is restricted personal development and validation only. Public access requires a separate security review, remediation or documented disposition of findings, server-side authorization, abuse controls, and public release testing. Anonymous upload and deletion must not be permitted in the recruiter-facing demonstration.

## 10. TLS and Operational Limitations

The deployed certificate expires March 17, 2027 at 07:56:12 UTC. Manual DNS-01 renewal is required under the current configuration; the enabled Certbot timer does not make manual renewal automatic. The initial renewal target is February 15, 2027. Monitoring warns at 30 days and becomes critical at seven days before expiry.

Other residual limitations include single-host availability, same-host backups, local-only monitoring, manual deployment and rollback, no independent second-host deployment reproduction, and unvalidated end-to-end recovery objectives. The provisional RPO is 24 hours assuming successful backups; the provisional RTO is 30 minutes and remains unmeasured.

## 11. Acceptance Gate Summary

| Batch | Scope | Final acceptance status |
|---|---|---|
| A–B | Preparation and provisioning | Complete per deployment record |
| C | Host security hardening | Complete for restricted scope |
| D | Docker infrastructure | Complete |
| E | Production application configuration | Complete |
| F | Private application deployment | Complete |
| G | Restricted HTTPS infrastructure | Complete |
| H | Production application testing | Complete |
| I.1–I.8 | Backup, recovery, monitoring and TLS operations | Complete for tested scope |
| I.9 | Documentation and configuration version control | Complete |
| I.10 | Final Phase 8 acceptance | Complete for restricted production |

## 12. Evidence and Next Steps

Detailed deployment and security reports remain on the production host under restricted permissions. Raw logs, database archives, authentication hashes, credentials and private keys are intentionally excluded from the repository. This report summarizes the recorded validation outcomes rather than reproducing private evidence.

Documentation review, sanitized Caddy template validation, infrastructure version control and final production acceptance have been completed. Phase 9 will address public read-only demonstration access and the remaining public-release security gates.

Related documents: [Deployment](deployment.md), [Operations](operations.md), [Security](security.md).

## 13. Final Production Acceptance and Sign-off

**Acceptance date:** December 17, 2026 (EST)

**Disposition:** Accepted for restricted production operation.

**Deployed application baseline:** `b88b3fd`

**Documentation and infrastructure baseline:** `37bf963`

Final acceptance testing confirmed the following:

| Acceptance area | Final result |
|---|---|
| Infrastructure services and timers | 7 of 7 active |
| Long-running application containers | 3 of 3 healthy |
| Initialization containers | 3 of 3 exited successfully |
| Failed systemd units | 0 |
| Available host memory | Approximately 1.4 GiB |
| Root filesystem utilization | 20% |
| Swap utilization | 0 bytes |
| Database migration | 443dac179894 |
| Persisted datalogs | 1 |
| Persisted telemetry samples | 1,902 |
| Orphan telemetry samples | 0 |
| Logical database checksums | 3 of 3 exact matches |
| Infrastructure monitoring | 17 passed, 0 warnings, 0 failures |
| Backup archive integrity | 2 of 2 verified |
| External HTTPS connectivity | Passed |
| TLS certificate verification | Passed |
| Unauthenticated HTTPS requests | HTTP 401 |
| Authenticated application and API access | Passed |
| Fresh browser authentication retest | 5 of 5 passed |
| Dashboard visualization and interaction | Passed |
| Documentation and infrastructure version control | Passed |

The final logical database checksums matched the previously
verified independent restoration and host reboot baselines.

The deployed application remains on its verified source baseline.
Documentation-only changes do not require rebuilding application
images or restarting production services.

### Residual Risks and Follow-up Requirements

The following limitations remain open:

- High and critical dependency vulnerability findings require
  remediation or documented disposition before public release.
- Database backups remain on the production host.
- The first unattended scheduled backup execution and retention
  expiration have not yet been independently verified.
- TLS renewal requires manual DNS-01 validation.
- Infrastructure monitoring does not provide external notifications.
- Recovery objectives remain provisional.
- Concurrent public workload capacity has not been established.
- Independent testing from an unauthorized external network
  remains outstanding.
- Precautionary rotation of the Caddy authentication password
  remains a credential hygiene follow-up.

### Acceptance Decision

Phase 8 is complete for the approved restricted production scope.

This acceptance does not authorize unrestricted public access or
represent comprehensive security certification.

Phase 9 will address vulnerability remediation, server-side access
controls, public read-only demonstration functionality, abuse
protection, presentation quality and public release verification.
