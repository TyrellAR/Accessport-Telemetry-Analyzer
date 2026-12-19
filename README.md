# Accessport Telemetry Analyzer

![Python](https://img.shields.io/badge/Python-3.14-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-backend-009688?logo=fastapi&logoColor=white)
![React](https://img.shields.io/badge/React-frontend-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-typed-3178C6?logo=typescript&logoColor=white)
![Automated tests](https://img.shields.io/badge/local_tests-349_passed-brightgreen)
![Frontend line coverage](https://img.shields.io/badge/frontend_line_coverage-89.09%25-brightgreen)
[![Continuous Integration](https://github.com/TyrellAR/Accessport-Telemetry-Analyzer/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/TyrellAR/Accessport-Telemetry-Analyzer/actions/workflows/ci.yml)

A full-stack automotive telemetry analysis application that transforms raw COBB Accessport CSV datalogs into structured, queryable time-series data and interactive visualizations.

Built with a layered Python backend and a typed React dashboard, the project emphasizes data integrity, efficient retrieval, maintainable architecture, and automated verification.

**Development status:** The core application and read-only demonstration are implemented and deployed on DigitalOcean. The December 18, 2026 regression passed 349 local tests, and all three CI jobs passed. Restricted deployment acceptance is complete; unrestricted public access and the v1.0.0 release remain pending final security review.

## Public demonstration

**Planned live demo:** https://ata.bracketsoftware.dev

The public demonstration provides read-only access to approved
vehicle telemetry datasets, interactive charts, aggregate metrics,
and paginated sensor data.

Administrative operations require server-side bearer-token authorization over a private SSH tunnel. The external HTTPS interface accepts only read requests, strips administrative credentials, and exposes only approved datalogs. Production API requests are rate limited.

The demonstration is deployed and verified from approved sources. General public access has not been enabled; final security review and release approval are pending.

### Demonstration dataset

The demonstration uses a sanitized recording from a Subaru WRX,
available at [`data/demo/wrx-demo.csv`](data/demo/wrx-demo.csv), containing 1,902 samples.

The dataset retains numerical sensor measurements while removing
original device, firmware and tune metadata. Timestamps represent
elapsed recording time rather than calendar dates.

The data is intended for engineering demonstration, not vehicle
diagnosis or tuning recommendations.

## Engineering highlights

| Metric | Latest verified result |
| --- | ---: |
| Backend tests | 186 passed (including PostgreSQL tests) |
| Frontend tests | 163 passed |
| Frontend line coverage | 89.09% |
| Initial JavaScript bundle | 239.41 kB (74.54 kB gzip) |
| Initial JavaScript reduction | 63.2% |
| Maximum samples per new upload | 20,000 |

[Features](#features) · [Architecture](#architecture) · [REST API](#rest-api) · [Local development](#local-development) · [Testing](#testing-and-quality-assurance) · [Roadmap](#development-roadmap)

## Features

- **CSV ingestion:** Extract Accessport model, firmware, vehicle and tune metadata; parse, validate and normalize telemetry.
- **Persistent storage:** SQLAlchemy models, indexed relational queries, foreign keys and cascade deletion.
- **Interactive dashboard:** Upload, select and delete datalogs; inspect metadata and paginated telemetry.
- **Telemetry analytics:** Database-calculated minimum, maximum and average for RPM, boost, AFR and coolant temperature.
- **Time-series visualization:** Nine selectable sensor channels, numeric timestamps, tooltips, missing-data handling and time-range controls.
- **Responsive interface:** Accessible controls, scrollable tables, loading and error states, independent request retries and a visualization error boundary.
- **Efficient retrieval:** Server-side pagination, independent metrics requests, bounded chart retrieval in batches of 1,000 samples, cancellation and stale-response protection.
- **Reliability:** Upload and deletion concurrency guards, transaction rollback on persistence failure, and temporary file cleanup.

## Technology stack

| Layer | Technologies |
| --- | --- |
| Backend | Python, FastAPI, Pydantic, pandas |
| Persistence | SQLAlchemy, SQLite, PostgreSQL 17, Alembic |
| Frontend | React, TypeScript, Vite, Recharts, CSS |
| Testing | pytest, Vitest, React Testing Library, MSW, Playwright |
| Continuous integration | GitHub Actions, Ubuntu 24.04 |
| Tooling | Ruff, ESLint, Prettier, Git, GitHub |
| Infrastructure | Docker Compose, Caddy, PostgreSQL 17 |
| Production infrastructure | DigitalOcean, Ubuntu 24.04 LTS, Docker Engine, Caddy, Let's Encrypt, systemd, UFW |

## Architecture

The application separates HTTP handling, application workflows, domain models, and persistence. Simple read operations use repositories directly; ingestion and metrics workflows use dedicated services.

```mermaid
flowchart TD
    A[COBB Accessport CSV] --> B[FastAPI upload endpoint]
    B --> C[Ingestion service]
    C --> D[Parse, extract metadata, validate, normalize]
    D --> E[Domain datalog]
    E --> F[Persistence service]
    F --> G[SQLAlchemy repository]
    G --> H[(SQLite / PostgreSQL)]
    H --> G
    G --> I[Telemetry and metrics API]
    I --> J[Typed TypeScript API client]
    J --> K[React hooks]
    K --> L[Dashboard]
```

### Engineering decisions

- **Layered architecture:** isolates data processing from HTTP and database concerns.
- **Relational storage:** associates telemetry samples with their parent datalog and supports cascade deletion.
- **Server-side pagination:** applies limit and offset at the database layer rather than loading the entire dataset into application memory. Timestamp and record ID provide deterministic ordering.
- **Database aggregation:** calculates summary metrics in a query scoped to the selected datalog.
- **Typed contracts:** Pydantic schemas and TypeScript interfaces define the API response structure.
- **Asynchronous state management:** the telemetry hook models idle, loading, success, and error states, uses structural equality to detect parameter changes, stable request-object identity to reject obsolete responses, and `AbortController` to cancel obsolete requests. Automated hook and dashboard integration tests exercise stale-response rejection and cancellation.
- **Controlled pagination:** the dashboard owns the selected datalog, page size, and offset; the hook retrieves the requested page, while the controls communicate navigation through callbacks. Page-size and datalog changes reset the offset without an additional synchronization effect.

### Data integrity and reliability

New uploads are subject to a 10 MiB application-level file limit and a 10–20,000 sample limit. Validation checks required columns, duplicate normalized names, missing timestamps, and invalid or infinite values in recognized numeric channels. Missing optional telemetry is preserved as database nulls. Persistence failures trigger rollback, and temporary upload files are cleaned up.

The chart independently enforces a 20,000-sample retrieval cap. Caddy additionally enforces an 11 MiB request body limit. Comprehensive malformed-input testing and large-file performance benchmarks remain future work.

### Frontend performance

The visualization is lazy-loaded, splitting chart-specific JavaScript and CSS from the initial application bundle.

| JavaScript artifact | Before code splitting | Latest build |
| --- | ---: | ---: |
| Initial bundle | 650.38 kB | 239.41 kB |
| Initial bundle (gzip) | 190.70 kB | 74.54 kB |
| Deferred visualization | — | 412.34 kB |
| Total JavaScript | 650.38 kB | 651.75 kB |

Initial JavaScript decreased by approximately **63.2%** (60.9% gzip). These are build artifact measurements, not measured browser startup latency improvements.

## Restricted production deployment

ATA runs on a single Ubuntu 24.04 LTS host with 1 vCPU, 2 GB RAM and 50 GB storage. The deployment is intentionally restricted while public-release security requirements are addressed.

```mermaid
flowchart TD
    A[Authorized client] -->|HTTPS| B[Cloud firewall and UFW]
    B --> C[Host Caddy: TLS and read-only API boundary]
    C -->|Loopback port 8080| D[Frontend container]
    D -->|Application network| E[FastAPI backend]
    E -->|Internal database network| F[(PostgreSQL 17)]
    F --> G[Persistent volume]
    F --> H[Scheduled logical backups]
    J[Administrator] -->|SSH tunnel + bearer token| D
    I[systemd monitoring] -.-> C
    I -.-> E
    I -.-> F
```

The backend and database have no published host ports. Production credentials are distinct, server-side and excluded from Git. Application containers run as non-root with restricted capabilities; the Compose production override bounds memory, CPU and process counts.

### Verified production results

| Acceptance area | Observed result |
|---|---|
| CSV ingestion | 1,902 samples persisted from the tracked sample datalog |
| Telemetry retrieval | Six pagination cases passed; all 1,902 timestamps matched the source |
| Aggregate metrics | All 12 RPM, boost, AFR and coolant statistics matched independent database queries |
| Negative requests | Nine invalid-input and request-boundary cases passed |
| Access boundary | Read-only HTTPS works from approved sources; private records and public mutations denied; private administrative access verified |
| Backup restoration | Isolated PostgreSQL restore; all three logical table checksums matched |
| Recovery | Individual container restarts and controlled host reboot verified |
| Monitoring | 17 checks passed; simulated warning and critical disk thresholds verified |

### Operational safeguards

- Daily logical PostgreSQL backups with SHA-256 verification and 14-day retention; manual service execution and isolated restoration verified. Unattended scheduled backup execution has been verified.
- Five-minute systemd monitoring with local journal reporting; automatic invocation verified.
- Bounded Docker logs and persistent journal retention.
- Publicly trusted TLS with source-restricted HTTPS access and documented manual DNS renewal.
- Public API route allowlist, private-by-default datalogs and server-side administrative authorization.
- Separate database administration, migration and runtime identities.

The environment is single-host, backups are currently stored on the same host, and monitoring does not deliver external alerts. Comprehensive load testing and full disaster recovery remain unverified. Outstanding high and critical scanner findings require reassessment before public release; scanner severity does not establish exploitability.

### Engineering documentation

- [Production deployment](docs/deployment.md) — infrastructure, configuration and deployment procedures.
- [Operational runbook](docs/operations.md) — monitoring, backups, restoration, updates and rollback.
- [Phase 8 acceptance evidence](docs/phase-8-acceptance.md) — verified results, final acceptance and residual limitations.
- [Security architecture and vulnerability management](docs/security.md) — historical and production findings, residual risks and public-release requirements.
- [v1.0 release notes and acceptance checklist](docs/release-1.0.md) — release candidate status and remaining launch gates.

## Project structure

Key directories:

```text
Accessport-Telemetry-Analyzer/
├── backend/
│   ├── app/
│   │   ├── main.py
│   │   ├── api/                 # HTTP endpoints
│   │   ├── database/
│   │   │   └── repositories/    # Database queries
│   │   ├── models/              # Domain models
│   │   ├── schemas/             # API response schemas
│   │   └── services/
│   │       ├── ingestion/       # Parsing and normalization
│   │       ├── persistence/     # Domain-to-database workflows
│   │       └── analysis/        # Telemetry metrics
│   ├── tests/
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── api/
│   │   ├── components/
│   │   ├── hooks/
│   │   ├── pages/
│   │   └── types/
│   ├── tests/                 # Unit and integration tests
│   ├── e2e/                   # Browser tests and isolated backend
│   ├── package.json
│   ├── playwright.config.ts
│   ├── vitest.config.ts
│   └── vite.config.ts
├── data/
│   ├── demo/                   # Sanitized demonstration telemetry
│   └── sample/
├── docs/                     # Deployment, operations, security and acceptance
├── infrastructure/           # Operational scripts, systemd units and config templates
├── compose.yaml
├── compose.production.yaml
├── .env.production.example
├── pyproject.toml             # Ruff configuration
└── README.md
```

## REST API

| Method | Endpoint | Description |
| --- | --- | --- |
| GET | `/` | API information |
| GET | `/health` | Liveness check |
| GET | `/ready` | Database connectivity readiness check |
| GET | `/api/logs` | List datalogs |
| GET | `/api/logs/{id}` | Retrieve datalog metadata |
| POST | `/api/logs/upload` | Upload a CSV using multipart form data |
| DELETE | `/api/logs/{id}` | Delete a datalog and its samples |
| GET | `/api/logs/{id}/telemetry` | Retrieve paginated telemetry |
| GET | `/api/logs/{id}/metrics` | Retrieve aggregate statistics |

In production, public HTTPS exposes only approved datalog read routes; API documentation is disabled and administrative mutations require a valid token through the private loopback interface. Local development has a separate configuration.

### Telemetry pagination

```http
GET /api/logs/42/telemetry?limit=100&offset=0
```

| Parameter | Default | Validation |
| --- | --- | --- |
| limit | 100 | Integer from 1 to 1000 |
| offset | 0 | Non-negative integer |

Response contract (illustrative, sample fields abbreviated):

```json
{
  "samples": [
    {"timestamp": 0.0, "rpm": 773, "boost": -9.21}
  ],
  "total": 5248,
  "limit": 100,
  "offset": 0
}
```

The total is the number of samples in the datalog, not just the current page. An offset beyond the available records returns HTTP 200 with an empty samples array and pagination metadata. Invalid bounds return HTTP 422; a missing datalog returns HTTP 404.

### Telemetry metrics

```http
GET /api/logs/42/metrics
```

Returns statistics for `boost`, `rpm`, `afr`, and `coolant_temp`, each containing `minimum`, `maximum`, and `average`. Existing empty datalogs return null statistics; nonexistent datalogs return HTTP 404.

Interactive Swagger documentation is available at `http://127.0.0.1:8000/docs` in local development; it is disabled in production.

## Local development

### Prerequisites

- Python 3.14.7 (verified runtime)
- Node.js 24 (verified with v24.22.2)
- npm and Git

SQLite is used for local development; PostgreSQL and Docker are not required.

### Backend

Run from the repository root:

```bash
git clone https://github.com/TyrellAR/Accessport-Telemetry-Analyzer.git
cd Accessport-Telemetry-Analyzer
python -m venv backend/.venv
source backend/.venv/bin/activate
python -m pip install -r backend/requirements.txt
python -m uvicorn backend.app.main:app --reload --port 8000
```

On Windows, activate the environment with `backend\.venv\Scripts\activate` instead.

### Frontend

In a second terminal, from the repository root:

```bash
cd frontend
npm ci
npm run dev
```

Open `http://localhost:5173`. The Vite development proxy forwards API requests to FastAPI. Upload the tracked sample CSV at `data/sample/datalog57.csv` to explore telemetry, metrics, and charts.

## Containerized local deployment

Docker Compose runs PostgreSQL, one-shot provisioning/migration/grant services, FastAPI and Caddy. The database and backend have no published host ports; the frontend binds to loopback. Application containers run as non-root with dropped capabilities and no-new-privileges. Database administration, migration and runtime identities are separated.

Copy `.env.docker.example` to `.env.docker`, replace all three password placeholders with distinct securely generated passwords (for example, run `openssl rand -hex 32` separately for each), and restrict the file to owner access (`chmod 600 .env.docker`). Never commit this file. Generate a separate administrative API token using `openssl rand -hex 32` and assign it to `ADMIN_API_TOKEN` in `.env.docker`.

```bash
docker compose --env-file .env.docker up -d --build
docker compose --env-file .env.docker ps -a
```

Open `http://127.0.0.1:8080` with the default port configuration. Select **Admin access** and enter the administrative API token from your local environment file to upload or delete datalogs. Newly uploaded datalogs are private by default. Stop with `docker compose --env-file .env.docker down` without `-v` to retain database storage.

The hardened deployment preserved the existing 1,902 telemetry samples during image replacement. Backup restoration and fresh deployment were also tested. See [Security architecture and vulnerability management](docs/security.md) for residual findings and deployment requirements. This local configuration is not approved for unrestricted public access.

## Testing and quality assurance

Latest local verification: December 18, 2026. Application release candidate: [`48d9645`](https://github.com/TyrellAR/Accessport-Telemetry-Analyzer/commit/48d9645).

| Layer | Framework | Tests | Status |
| --- | --- | ---: | --- |
| Backend unit and integration | pytest | 186 | Passed |
| Frontend unit and integration | Vitest, React Testing Library, MSW | 163 | Passed |
| Browser end-to-end | Playwright | 9 | Passing |
| **Local unit and integration total** | | **349** | **349 passed** |

Backend Ruff lint and format checks, frontend TypeScript checks, ESLint and production build all passed. The backend suite emitted one third-party deprecation warning.

### Frontend coverage

| Statements | Branches | Functions | Lines |
| ---: | ---: | ---: | ---: |
| 88.39% | 83.17% | 88.46% | **89.09%** |

The API client and datalog API modules achieve 100% line coverage. Hook and component tests exercise loading, errors, cancellation, stale responses, pagination, rendering and mutation guards. Dashboard integration tests exercise application workflows using mocked HTTP responses.

Backend tests cover ingestion, metadata, normalization, validation, persistence, cascade deletion, API lifecycle, pagination, metrics, rollback and upload cleanup. Backend code coverage has not yet been measured.

### Backend verification

From the repository root, with the backend environment and dependencies installed:

```bash
source backend/.venv/bin/activate
python -m pip install -r backend/requirements-dev.txt
ruff check backend
ruff format --check backend
python -m pytest backend/tests -v
```

### Frontend verification

```bash
cd frontend
npm ci
npm run test:typecheck
npm run test:coverage
npm run lint
npm run build
```

Use Node.js v24.22.2 (the verified local runtime). Coverage reports are generated under `frontend/coverage/`.

### Browser end-to-end tests

The Playwright suite covers real CSV uploads, charts, pagination, persistence across reloads, invalid uploads, deletion, mobile layout and mutation concurrency. Dedicated test servers use an isolated temporary SQLite database.

With backend dependencies installed in `backend/.venv` and frontend dependencies installed:

```bash
cd frontend
npx playwright install chromium
npm run test:e2e
```

To discover tests without launching a browser:

```bash
npm run test:e2e -- --list
```

All nine Playwright browser tests pass on GitHub-hosted Ubuntu 24.04 runners. Browser execution is performed in CI because the local macOS 12 development environment does not support the installed Playwright Chromium version.

### Continuous integration

GitHub Actions executes three independent jobs on pushes and pull requests targeting `main`, with support for manual execution.

| CI job | Verification |
|---|---|
| Backend Quality Checks | Ruff linting, formatting, and 186 pytest tests (including PostgreSQL integration when configured) |
| Frontend Quality Checks | TypeScript validation, 163 Vitest tests, coverage, ESLint, and production build |
| Playwright Browser Tests | Nine browser tests against isolated frontend and backend servers |

The workflow generates four downloadable artifacts:

- Backend JUnit test results.
- Frontend HTML and LCOV coverage reports.
- Compiled frontend production build.
- Playwright browser test reports and available failure diagnostics.

[CI run #18](https://github.com/TyrellAR/Accessport-Telemetry-Analyzer/actions/runs/50262141792) for commit `c76083c` completed successfully on December 18, 2026. Backend, frontend and Playwright jobs all passed. The browser suite has nine established tests; the latest run summary confirms job success rather than an individual test count.

The Continuous Integration badge reflects live workflow status. Test-count and coverage badges represent the most recently documented verification results.

## Development roadmap

| Phase | Status |
| --- | --- |
| 1. Project foundation | Complete |
| 2. Telemetry ingestion | Complete |
| 3. Database and persistence | Complete |
| 4. REST API and metrics | Complete |
| 5. Frontend dashboard | Complete |
| 6. Testing and quality assurance | Complete |
| 7. Infrastructure and CI/CD | Complete (local deployment and CI) |
| 8. Production deployment | Complete — restricted production accepted |
| 9. Public demonstration and release | Demonstration deployed and verified; final security review and public release pending |

### Version 1.0 release milestones

- [x] Implement ingestion, persistence, REST API and interactive dashboard.
- [x] Establish backend and frontend automated testing and validation safeguards.
- [x] Implement browser E2E suite.
- [x] Establish GitHub Actions CI and execute browser tests.
- [x] Configure PostgreSQL, Alembic migrations and environment settings.
- [x] Containerize backend and frontend with Docker Compose.
- [x] Verify local security hardening, upload restrictions and backup restoration.
- [x] Deploy restricted production with HTTPS, monitoring and backup scheduling.
- [x] Verify isolated database restoration and controlled server reboot recovery.
- [x] Complete Phase 8 final acceptance.
- [x] Implement read-only public demonstration and protect mutation endpoints.
- [x] Verify the deployed read-only demonstration, private administrative boundary and production monitoring.
- [ ] Complete the targeted residual-risk review, including remaining request-body handling verification, and approve public exposure.
- [ ] Capture sanitized screenshots, enable and verify public access after approval, and publish the versioned release.

## Future research and enhancements

Beyond Version 1.0, potential directions include large-datalog and load benchmarking, vehicle profiles, datalog and tune comparisons, digital signal processing, anomaly detection, exportable reports, real-time ingestion, CAN bus integration, and embedded sensor acquisition.

## Important note

This application is intended for data analysis and visualization. Telemetry observations are not definitive mechanical diagnoses, tuning recommendations, or proof of vehicle safety. The available channels depend on the source datalog and Accessport configuration.

## License

Personal software engineering portfolio project. The original protected contributions are proprietary. See the [rights notice](LICENSE). Third-party materials retain their applicable licenses and notices. No general open-source license is granted.

## Author

**Tyrell Robbins** — Computer Science student and software/IT professional interested in software engineering, systems, automotive telemetry, and embedded technologies.
