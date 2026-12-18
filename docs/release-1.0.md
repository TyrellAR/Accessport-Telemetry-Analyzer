# Version 1.0 — release candidate

**Status:** Restricted demonstration deployed and validated December 18, 2026. Public access and the v1.0.0 tag/release are pending final security review. This is a portfolio demonstration, not a paid or multi-tenant production service.

## Release highlights

- COBB Accessport CSV parsing, validation, normalization and relational persistence.
- Interactive dashboard with nine chart channels, paginated telemetry and aggregate RPM, boost, AFR and coolant statistics.
- Curated Subaru WRX demonstration dataset with 1,902 samples; existing private records are excluded from anonymous access.
- Server-side administrative authorization, read-only external HTTPS interface, and private SSH-tunneled administration.
- PostgreSQL migrations, non-root container deployment, CI, scheduled backups and health monitoring.

## Verified acceptance

| Check | Result |
| --- | --- |
| Backend regression (including PostgreSQL) | 186 passed |
| Frontend regression | 163 passed |
| Total local unit/integration tests | 349 passed |
| Frontend line coverage | 89.09% |
| GitHub Actions [run #18](https://github.com/TyrellAR/Accessport-Telemetry-Analyzer/actions/runs/50262141792) | All three jobs succeeded |
| Browser end-to-end suite | Nine established cases; CI job succeeded |
| HTTPS acceptance | 13 checks passed under restricted access |
| Administrative isolation | Three checks passed |
| Monitoring | 17 checks passed |
| Desktop/mobile visual acceptance | Completed under restricted access |

Application candidate: [`48d9645`](https://github.com/TyrellAR/Accessport-Telemetry-Analyzer/commit/48d9645).
Operational configuration and monitoring synchronized at [`c76083c`](https://github.com/TyrellAR/Accessport-Telemetry-Analyzer/commit/c76083c).

## Remaining release gates

- [ ] Review current dependency findings and available updates, prioritize externally reachable components, and record any remaining accepted risk.
- [ ] Resolve or explicitly assess outstanding HTTP/2 request-body handling verification; confirm privacy and mutation denial remain intact.
- [ ] Verify health, fresh backup, monitoring and rollback readiness following any changes.
- [ ] Obtain explicit approval for general public HTTPS access before changing firewall rules; verify from an external source afterwards.
- [ ] Capture sanitized desktop/mobile screenshots and publish the demo link as live only after external verification.
- [ ] Confirm CI and publish the v1.0.0 tag and GitHub release.

If the review cannot support public exposure, preserve the restricted deployment and defer the public launch rather than silently accepting risk.

## Known limitations

Single-host operation, same-host backups, manual TLS renewal, no external alerts, limited performance characterization, and no multi-user account or billing system. An isolated database restore was verified, but full disaster recovery and full release rollback are not independently established. See [security assessment](security.md), [deployment guide](deployment.md) and [operational runbook](operations.md).
