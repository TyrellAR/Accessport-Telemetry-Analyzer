# Accessport Telemetry Analyzer

A full-stack automotive data analysis application for importing, processing, storing, and exploring vehicle telemetry recorded by the COBB Accessport.

The project turns raw CSV datalogs into structured, queryable time-series data through a layered Python backend and a React dashboard. It emphasizes data integrity, maintainable architecture, efficient retrieval, and automated testing.

> **Status — December 11, 2026:** Phase 5 frontend implementation is complete and pushed (`18c1ef6`); all 18 final manual regression checks were reported complete. Phase 6 testing and quality assurance is next. A fresh backend regression result and final post-cleanup build output remain to be recorded.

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
- Reusable pagination controls with first/previous/next/last navigation, page-size selection, accessible labels, loading-state disabling, and responsive styling.
- Dashboard-owned pagination state and callbacks that reset the offset on datalog or page-size changes.

- Responsive metrics cards displaying full-datalog minimum, maximum and average for RPM, boost, AFR and coolant temperature, with null, loading and error handling.
- Independent metrics retrieval keyed by datalog ID, without refetching on table pagination changes.

- Interactive Recharts time-series visualization with nine selectable sensor channels, numeric timestamps, tooltips, missing-data handling and client-side range controls.
- Independent chart retrieval in sequential batches of 1,000 samples, with cancellation, page consistency checks and a provisional 20,000-sample limit. Larger logs retain table and metrics access but display a chart limit error.

- Dashboard deletion with confirmation, selection reset and list refresh.
- Independent request retries and visualization error boundary.
- Lazy-loaded visualization with JavaScript and CSS code splitting.
- Responsive dashboard and scrollable telemetry table, accessible headings and upload controls.

### In progress

- Comprehensive automated frontend tests, integration testing and validation hardening.

## Technology stack

| Layer | Technologies |
| --- | --- |
| Backend | Python, FastAPI, Pydantic, Pandas |
| Persistence | SQLAlchemy, SQLite |
| Frontend | React, TypeScript, Vite, Recharts, CSS |
| Testing and tooling | Pytest, ESLint, Prettier, Git, GitHub |
| Planned | PostgreSQL, Alembic, Docker, GitHub Actions, cloud hosting |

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

Latest reported local verification (December 6–11, 2026):

| Check | Result |
| --- | --- |
| Backend Pytest suite | 103 passed, 1 third-party deprecation warning |
| TypeScript type checking | Passed (Task 8 reported local verification) |
| ESLint | Passed (Task 8 reported local verification) |
| Existing dashboard manual regression checks | 9 passed |
| Pagination controls manual checks | 14 passed |
| Production build | Passed (Task 8 reported local verification) |
| Live dashboard pagination integration | Manual verification passed, including boundary recovery, rapid switching and network failure recovery |
| Metrics dashboard integration | 15 implementation/build/manual checklist items reported passed |
| Visualization integration | 21 final implementation/runtime/performance/Git checklist items reported passed; implementation commit `5e44f4a` (9 files, +1,109/-5 lines) |
| Final Task 8 chart build | 378 ms; JS 650.38 kB (gzip 190.70 kB), CSS 11.49 kB (gzip 2.67 kB); nonfatal chunk-size warning |
| Task 9 frontend verification | Prettier, TypeScript, ESLint and production build passed in the supplied December 11 output; final post-cleanup output not yet supplied |
| Task 9 manual regression | 18/18 checks reported complete |
| Task 9 implementation | `18c1ef6` (16 files, +620/-49 lines); staged whitespace check passed |
| Automated frontend and end-to-end tests | Planned |

### Frontend bundle optimization

Measured Task 8 versus the supplied Task 9 build:

| Metric | Task 8 | Task 9 |
| --- | ---: | ---: |
| Initial JavaScript | 650.38 kB | 239.40 kB |
| Initial JavaScript (gzip) | 190.70 kB | 74.43 kB |
| Deferred visualization JavaScript | — | 415.98 kB |
| Total JavaScript | 650.38 kB | 655.38 kB |
| Initial CSS | 11.49 kB | 12.90 kB |
| Deferred visualization CSS | — | 1.53 kB |
| Chunk-size warning | Present | Absent |

Initial JavaScript decreased by 63.19% (60.97% gzip). These are build artifact measurements, not browser startup latency benchmarks. The Task 9 output predates final cleanup confirmation. The previous backend baseline remains 103 passing tests; a fresh run has not been supplied.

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
| 5. Frontend | Implementation complete; final automated verification evidence pending |
| 6. Comprehensive testing | Current |
| 7. Production engineering | Planned |
| 8. Cloud deployment | Planned |

### Phase 5 — Frontend

- [x] React/TypeScript foundation and development proxy
- [x] Typed API client, datalog listing and upload
- [x] Datalog selection and telemetry display
- [x] Task 6: server-side pagination, typed response, reusable controls and dashboard integration
- [x] Task 6.9: manual end-to-end verification, boundary correction and Git integration
- [ ] Deterministic automated frontend race-condition tests (Phase 6)
- [x] Task 7: metrics summaries, independent retrieval hook, responsive cards and dashboard integration
- [x] Task 8: interactive charts, bounded full-datalog retrieval and time-range controls (advanced downsampling deferred unless needed)
- [x] Task 9: deletion controls, code splitting, responsive layout, accessibility and error recovery (`18c1ef6`)
- [ ] Record fresh backend regression and final post-cleanup frontend build output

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
## Testing and Quality Assurance

The Accessport Telemetry Analyzer includes automated testing across its backend, frontend, and end-to-end application workflows.

### Testing Summary

| Testing Layer | Framework | Tests | Status |
|---|---|---:|---|
| Backend unit and integration | pytest | 124 | Passing |
| Frontend unit and integration | Vitest, React Testing Library, MSW | 159 | Passing |
| End-to-end browser testing | Playwright | 9 | Implemented; CI execution pending |
| **Total** | | **292** | **283 verified passing** |

### Frontend Code Coverage

| Metric | Coverage |
|---|---:|
| Statements | 89.58% |
| Branches | 86.00% |
| Functions | 90.00% |
| Lines | 90.34% |

### Backend Validation and Reliability

The ingestion pipeline and API include safeguards for:

- CSV file validation and a 10 MiB application-level upload limit.
- Telemetry datasets containing between 10 and 20,000 samples.
- Required telemetry columns and duplicate normalized column names.
- Missing timestamps, invalid numeric values, and infinite values.
- Preservation of missing optional telemetry values as database nulls.
- Database transaction rollback following persistence failures.
- Temporary upload file cleanup.
- Paginated telemetry retrieval and aggregated sensor statistics.

### Running Backend Tests

From the repository root:

```bash
source backend/.venv/bin/activate
python -m pytest backend/tests -v
```

Backend linting and formatting use Ruff.

```bash
python -m pip install ruff==0.17.7
ruff check backend
ruff format --check backend
```

### Running Frontend Tests

The frontend has been verified using Node.js v24.22.2.

```bash
cd frontend
npm ci
npm run test:typecheck
npm test
npm run test:coverage
npm run lint
npm run build
```

### End-to-End Testing

Playwright tests cover real CSV uploads, telemetry visualization, pagination, persistence, deletion, invalid uploads, responsive layouts, and mutation concurrency controls.

The E2E environment uses an isolated temporary SQLite database and dedicated test servers.

```bash
cd frontend
npx playwright install chromium
npm run test:e2e
```

A supported Playwright operating system is required. All nine browser tests have been discovered successfully; browser execution is pending verification through Linux-based continuous integration.

### Development Status

- Phases 1–5: Core application and frontend implementation completed.
- Phase 6: Testing, quality assurance, and backend validation implemented. Local regression checks passed.
- Phase 7: Infrastructure, containerization, PostgreSQL, database migrations, and continuous integration.
- Phase 8: Production deployment and release verification.