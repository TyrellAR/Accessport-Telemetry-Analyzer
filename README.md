# Accessport Telemetry Analyzer

A full-stack automotive data analysis application for importing, processing, storing, and exploring vehicle telemetry recorded by the COBB Accessport.

The project turns raw CSV datalogs into structured, queryable time-series data through a layered Python backend and a React dashboard. It emphasizes data integrity, maintainable architecture, efficient retrieval, and automated testing.

> **Status — December 10, 2026:** In active development. Core backend and dashboard workflows are implemented. Local development has completed Phase 5, Task 6.7 (pagination controls) and reached Task 6.8.6 (dashboard integration). Recent implementation and test results describe local work that may not yet be committed to this repository.

## Features

### Implemented in development

- CSV upload, parsing, metadata extraction, validation, and normalization.
- Extraction of Accessport model, firmware, vehicle, and reflash/realtime tune information.
- SQLAlchemy persistence of datalogs and telemetry samples, with foreign keys, indexes, and cascade deletion.
- REST endpoints for uploading, listing, retrieving, and deleting datalogs.
- Chronologically ordered telemetry retrieval with database-level pagination.
- Aggregate minimum, maximum, and average statistics for RPM, boost, AFR, and coolant temperature.
- React dashboard with CSV upload, datalog selection, metadata and telemetry display.
- Typed API client and custom hooks for asynchronous retrieval, loading and error states, and request cancellation.
- Structured pagination response includes samples, total count, limit, and offset.
- Reusable pagination controls with first/previous/next/last navigation, page-size selection, accessible labels, loading-state disabling, and responsive styling (local).
- Dashboard-owned pagination state and callbacks that reset the offset on datalog or page-size changes (local).

### In progress

- Connecting pagination controls to the live dashboard and verifying the complete request/response workflow.
- Verification of page boundaries, page-size changes, rapid navigation, and stale-response protection.
- Frontend metrics cards and interactive time-series charts.

## Technology stack

| Layer | Technologies |
| --- | --- |
| Backend | Python, FastAPI, Pydantic, Pandas |
| Persistence | SQLAlchemy, SQLite |
| Frontend | React, TypeScript, Vite, CSS |
| Testing and tooling | Pytest, ESLint, Prettier, Git, GitHub |
| Planned | Recharts visualization, PostgreSQL, Alembic, Docker, GitHub Actions, cloud hosting |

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
    G --> H[(SQLite)]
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
- **Asynchronous state management:** the telemetry hook models idle, loading, success, and error states, uses structural equality to detect parameter changes, stable request-object identity to reject obsolete responses, and `AbortController` to cancel obsolete requests. Deliberately delayed and out-of-order response tests remain planned.
- **Controlled pagination:** the dashboard owns the selected datalog, page size, and offset; the hook retrieves the requested page, while the controls communicate navigation through callbacks. Page-size and datalog changes reset the offset without an additional synchronization effect.

## Project structure

Key directories (including recent local development):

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
│   ├── package.json
│   └── vite.config.ts
├── data/
│   └── sample/
└── README.md
```

## REST API

| Method | Endpoint | Description |
| --- | --- | --- |
| GET | `/` | API information |
| GET | `/health` | Health check |
| GET | `/api/logs` | List datalogs |
| GET | `/api/logs/{id}` | Retrieve datalog metadata |
| POST | `/api/logs/upload` | Upload a CSV using multipart form data |
| DELETE | `/api/logs/{id}` | Delete a datalog and its samples |
| GET | `/api/logs/{id}/telemetry` | Retrieve paginated telemetry |
| GET | `/api/logs/{id}/metrics` | Retrieve aggregate statistics |

### Telemetry pagination

```http
GET /api/logs/42/telemetry?limit=100&offset=0
```

| Parameter | Default | Validation |
| --- | --- | --- |
| limit | 100 | Integer from 1 to 1000 |
| offset | 0 | Non-negative integer |

Latest locally verified response contract (illustrative, sample fields abbreviated):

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

The total is the number of samples in the datalog, not just the current page. An offset beyond the available records returns HTTP 200 with an empty samples array and pagination metadata. Invalid bounds return HTTP 422; a missing datalog returns HTTP 404. Older commits may still return a bare array.

### Telemetry metrics

```http
GET /api/logs/42/metrics
```

Returns statistics for `boost`, `rpm`, `afr`, and `coolant_temp`, each containing `minimum`, `maximum`, and `average`. Existing empty datalogs return null statistics; nonexistent datalogs return HTTP 404.

Interactive Swagger documentation is available at `http://127.0.0.1:8000/docs` when the backend is running.

## Local development

### Prerequisites

- Python 3.11+ (latest local testing used Python 3.14.7)
- Node.js 24 LTS recommended for the Vite toolchain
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

Open `http://localhost:5173`. The Vite development proxy forwards API requests to FastAPI. A sample CSV is available under `data/sample/`.

## Testing

Latest reported local verification (December 6–10, 2026):

| Check | Result |
| --- | --- |
| Backend Pytest suite | 103 passed, 1 third-party deprecation warning |
| TypeScript type checking | Passed at Task 6.7; full integration recheck pending |
| ESLint | Passed at Task 6.7; full integration recheck pending |
| Existing dashboard manual regression checks | 9 passed |
| Pagination controls manual checks | 14 passed |
| Production build (Task 6.7) | Passed; Vite build 219 ms, gzip JS 70.79 kB, CSS 1.94 kB |
| Live dashboard pagination integration | Verification pending |
| Automated frontend and end-to-end tests | Planned |

Backend coverage includes parsing, metadata, validation, normalization, domain models, persistence round trips, repository operations, cascade deletion, API lifecycle, metrics, and pagination edge cases. API tests use an isolated test database.

From the repository root:

```bash
source backend/.venv/bin/activate
python -m pytest backend/tests -v
```

From the frontend directory:

```bash
npx tsc --noEmit -p tsconfig.app.json
npm run lint
npm run build
```

These results describe local development verification, not a CI run or a measured coverage percentage.

## Development roadmap

| Phase | Status |
| --- | --- |
| 1. Project and backend foundation | Core complete |
| 2. Data ingestion | Complete |
| 3. Database and persistence | Complete |
| 4. REST API and metrics | Core complete; additional hardening planned |
| 5. Frontend | In progress |
| 6. Comprehensive testing | In progress |
| 7. Production engineering | Planned |
| 8. Cloud deployment | Planned |

### Phase 5 — Frontend

- [x] React/TypeScript foundation and development proxy
- [x] Typed API client, datalog listing and upload
- [x] Datalog selection and telemetry display
- [x] Database-backed pagination and structured response contract (local)
- [x] Pagination-aware telemetry hook refactor and existing dashboard regression checks (local)
- [x] Task 6.7: reusable PaginationControls component and manual verification (local)
- [ ] Task 6.8: dashboard pagination integration (in progress)
  - [x] 6.8.1–6.8.3: architecture review, state ownership, and navigation callbacks
  - [x] 6.8.4: request-instance identity protection implemented; runtime race testing pending
  - [x] 6.8.5: connect pagination state to the telemetry hook
  - [ ] 6.8.6: connect pagination controls and run live API smoke tests (current)
  - [ ] 6.8.7: loading, empty datasets, and invalid offset handling
  - [ ] 6.8.8: integration verification
- [ ] Task 6.9: pagination edge cases, cancellation and race-condition testing
- [ ] Task 7: metrics summaries
- [ ] Task 8: interactive charts and efficient time-series retrieval/downsampling
- [ ] Task 9: responsive layout, accessibility, loading/error/empty states

### Version 1.0 release milestones

- [ ] Complete frontend component, hook, integration and end-to-end testing
- [ ] Harden validation, upload limits, and large-datalog performance
- [ ] Configure PostgreSQL, database migrations, environment settings and logging
- [ ] Containerize backend and frontend with Docker Compose
- [ ] Establish CI/CD with GitHub Actions
- [ ] Deploy frontend, backend and database with HTTPS, monitoring and backups
- [ ] Publish screenshots, architecture documentation, live demo and versioned release

## Future research and enhancements

Beyond Version 1.0, potential directions include vehicle profiles, datalog and tune comparisons, digital signal processing, anomaly detection, exportable reports, real-time ingestion, CAN bus integration, and embedded sensor acquisition.

## Important note

This application is intended for data analysis and visualization. Telemetry observations are not definitive mechanical diagnoses, tuning recommendations, or proof of vehicle safety. The available channels depend on the source datalog and Accessport configuration.

## License

Personal software engineering portfolio project. A formal open-source license may be added in the future.

## Author

**Tyrell Robbins** — Computer Science student and software/IT professional interested in software engineering, systems, automotive telemetry, and embedded technologies.
