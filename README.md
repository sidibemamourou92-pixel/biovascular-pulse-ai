# BioVascular Pulse AI

**Contactless Physiological Intelligence.**

BioVascular Pulse AI is a SaaS platform that will extract physiological signals from standard webcam
video using remote photoplethysmography (rPPG), for personal, professional, research and enterprise
environments.

> **Disclaimer.** BioVascular Pulse AI is a wellness and research-oriented platform. It is not a medical
> device, does not provide a diagnosis and does not replace professional medical assessment.

## Status

Development follows the 10-phase plan in [`docs/ROADMAP.md`](docs/ROADMAP.md). **Phases 1–5 are complete:**
the SaaS foundation, in-browser webcam acquisition with face tracking, pulse-waveform extraction (GREEN,
CHROM, POS, ICA) and **heart-rate estimation with signal-quality assessment** — reported as *Estimated* with a
confidence, or as an explicit failure with no value. Heart-rate values have not yet been validated against a
reference device. PRV and respiration (phase 6) are **not implemented yet**; the UI labels them and never
simulates them.

| Area | State |
|---|---|
| Architecture, Docker, Nginx, CI | ✅ Done |
| Database schema (19 tables) + Alembic migrations | ✅ Done |
| Authentication: register, login, logout, refresh rotation, email verification, password reset/change, session management | ✅ Done |
| Role-based access control (6 roles) and multi-tenant isolation | ✅ Done (tested) |
| Landing page (13 sections), legal pages (drafts) | ✅ Done |
| Dashboard (history, trends, date filters, value-status labels), settings, organization view | ✅ Done — empty until measurements exist |
| Account deletion, measurement-history deletion (GDPR) | ✅ Done |
| Subscription plans catalogue + provider abstraction | ✅ Catalogue; payments not connected |
| Webcam acquisition: permissions, live preview, face landmarks, skin regions, lighting / movement / position / FPS checks, timed acquisition with quality verdict — all in the browser | ✅ Phase 3 (Preview) |
| rPPG signal extraction: GREEN / CHROM / POS / ICA in the browser and in a Python reference engine (cross-validated to ~1e-14), live waveform, motion-artifact flags, CSV export, consented server reference check | ✅ Phase 4 (Preview · experimental) |
| Heart rate per algorithm (windowed spectral estimate, blind SNR, beat cross-check, confidence, explicit failure), live estimate, per-window chart, consented saving, consent management, dashboard history | ✅ Phase 5 (Preview · values *Estimated*) |
| PRV (experimental), respiratory rate (experimental) | ⏳ Phase 6 |
| Professional, research, enterprise workspaces, reports, billing | ⏳ Phases 7–9 |

## Tech stack

- **Frontend:** React 19, TypeScript 6, Vite 8, Tailwind CSS 4, React Router 7, TanStack Query 5, Recharts 3, Lucide
- **In-browser vision:** MediaPipe Tasks Vision 1.1.1 (Face Landmarker, WebAssembly) in a Web Worker, self-hosted
- **Backend:** Python 3.13, FastAPI, Pydantic 2, SQLAlchemy 2.1, Alembic, Argon2id, PyJWT
- **Data:** PostgreSQL 16, Redis 7 (shared rate-limit counters)
- **Infrastructure:** Docker, Docker Compose, Nginx (unprivileged), GitHub Actions
- **Signal engine:** TypeScript (browser) and NumPy 2.5 / SciPy 1.18 (server reference); scikit-learn in tests
  only (independent FastICA cross-check). OpenCV/MediaPipe-Python for offline dataset processing and PyTorch for
  later AI work arrive with the phases that use them.

## Quick start (Docker)

```bash
cp .env.example .env
```

Edit `.env`: set `POSTGRES_PASSWORD` and `SECRET_KEY` (and `FIELD_ENCRYPTION_KEYS` — the commands to
generate them are at the top of the file). Then:

```bash
docker compose up -d --build --wait
```

Open <http://localhost:8080>. API docs: <http://localhost:8080/api/v1/docs>.

With `EMAIL_BACKEND=console`, verification and password-reset emails are written to the backend log:

```bash
docker compose logs backend | grep -A3 "console email"
```

Create a platform administrator:

```bash
docker compose exec backend python -m app.cli create-superadmin --email admin@example.com
```

## Local development

Requirements: Python 3.12+, Node 22+, PostgreSQL 16 (e.g. `docker compose up -d db`).

```bash
cd backend
python -m venv .venv && .venv/bin/pip install -r requirements-dev.txt
cp .env.example .env          # adjust DATABASE_URL
.venv/bin/alembic upgrade head
.venv/bin/uvicorn app.main:app --reload --port 8000
```

```bash
cd frontend
npm ci
npm run dev                   # http://localhost:5173, proxies /api to :8000
```

The Vite dev server proxies `/api` so the HttpOnly refresh cookie stays same-origin, exactly as behind Nginx.

`npm run dev` and `npm run build` first run `npm run prepare:vision`, which copies the MediaPipe WebAssembly
runtime into `public/vision/` and downloads the Face Landmarker model (3.8 MB) **once**, verifying its SHA-256.
This needs access to `storage.googleapis.com` at build time; offline, place `face_landmarker.task` in
`frontend/public/vision/` yourself — the checksum is still enforced. At runtime the browser only ever
contacts your own origin.

Camera access requires HTTPS (or `localhost`).

## Tests and quality checks

```bash
make test        # backend (pytest, PostgreSQL) + frontend (Vitest)
make lint        # ruff + eslint + tsc
```

- **Backend (209 tests):** authentication flows, refresh-token rotation, rate limiting, RBAC, tenant isolation,
  measurement scoping, database integrity constraints (an `UNAVAILABLE` value cannot carry a number),
  encryption at rest, migration integrity; the signal engine (filters vs. SciPy, detrending, resampling,
  illumination compensation, motion detection, each algorithm's validation and recovery of synthetic pulses
  at 55–110 bpm with noise, jitter and darker skin tones, robustness to in-band light flicker, FastICA vs.
  scikit-learn, no fabricated signal from constant input, ICA non-convergence), heart rate (spectrum, peak
  leakage guard, SNR, peak detection vs. SciPy, window statuses, every failure path, noise never yields a
  value), a check that the shared cross-validation fixtures still match the engine, the `/analysis/rppg`
  endpoint, measurement saving (consent, server-decided status, rejected fields, plan limit, privacy) and
  consent withdrawal.
  Tests require PostgreSQL at `TEST_DATABASE_URL` (default `…/biovascular_test`, created automatically by
  the Compose database). **The test database is wiped on every run.**
- **Frontend (179 tests):** components, API client (refresh-and-retry), auth pages, routing guards, landing
  page, pricing, contact form, dashboard states; camera errors and permission handling, landmark geometry,
  skin-region pixel statistics, quality rules (poor lighting, movement, low FPS, partial / no / multiple
  faces), acquisition verdicts, the capture state machine, live and recorded heart rate, saving with consent,
  consent withdrawal, the worker's third-party request guard; and **cross-validation of the browser signal
  and heart-rate library against the Python/SciPy engine** on shared fixtures (`make fixtures` regenerates
  them). The SNR threshold calibration is reproducible with `backend/scripts/calibrate_snr_threshold.py`.

Any physiological values in tests are synthetic fixtures for software testing only.

## Project layout

```
backend/            FastAPI application
  app/core/         config, security, rate limiting, errors, request context
  app/models/       SQLAlchemy models (19 tables)
  app/schemas/      Pydantic request/response models
  app/services/     domain logic (auth, users, measurements, organizations, billing, email, audit)
  app/signal/       rPPG reference engine (filters, preprocessing, motion, algorithms/, pipeline)
  app/api/v1/       REST routers
  alembic/          migrations (schema + plan catalogue seed)
  scripts/          signal cross-validation fixture generator
  tests/
frontend/           React SPA
  src/components/   design system (ui/), layouts, dashboard widgets, brand
  src/features/analysis/  camera, vision worker, quality checks, traces, signal/ (browser rPPG engine)
  src/pages/        landing, auth, app (dashboard/analysis/settings/organization), legal
  src/lib/          API client, auth context, formatting, date ranges
infra/nginx/        reverse proxy, security headers (CSP), TLS example
docs/               architecture, design system, roadmap
```

## Security and privacy highlights

- Argon2id password hashing; 15-minute JWT access tokens kept in memory only; HttpOnly, `SameSite=Strict`
  refresh cookie with rotation, a short reuse grace window, and server-side revocation checked on every request.
- Uniform error messages (no account enumeration); per-IP and per-account rate limits; audit log with truncated IPs.
- Participant identifiers are encrypted at the application level (Fernet, key rotation supported).
- Organisation data is isolated per tenant; non-members receive `404`, never a hint that a tenant exists.
- Staging/production refuse to start with insecure settings (default secret, missing encryption key,
  non-secure cookies, console email).
- Raw webcam video is never stored or uploaded: frames are processed in a Web Worker on the device, and the
  CSP (`connect-src 'self'`) blocks any third-party connection; the worker additionally refuses cross-origin
  requests (the face-tracking runtime's built-in usage logging is blocked). The schema has no place to put video.
- Derived results are stored only after explicit consent, recorded with its policy version; withdrawing it in
  Settings deletes the stored history. The server, not the browser, decides how a value is labelled.

See [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) for details.
