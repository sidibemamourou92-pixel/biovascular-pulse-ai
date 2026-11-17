# BioVascular Pulse AI

**Contactless Physiological Intelligence.**

BioVascular Pulse AI is a SaaS platform that will extract physiological signals from standard webcam
video using remote photoplethysmography (rPPG), for personal, professional, research and enterprise
environments.

> **Disclaimer.** BioVascular Pulse AI is a wellness and research-oriented platform. It is not a medical
> device, does not provide a diagnosis and does not replace professional medical assessment.

## Status

Development follows the 10-phase plan in [`docs/ROADMAP.md`](docs/ROADMAP.md). **Phases 1–8 are complete:**
the SaaS foundation, in-browser webcam acquisition with face tracking, pulse-waveform extraction (GREEN,
CHROM, POS, ICA), **heart-rate estimation with signal-quality assessment** — reported as *Estimated* with a
confidence, or as an explicit failure with no value — and **experimental pulse-rate variability (PRV) and
breathing rate**, each reported only when its own quality gates pass — plus a **professional workspace**
(participants who give and withdraw their own consent through a private link), a **research workspace**
(local re-analysis with adjustable parameters) and an **enterprise workspace** (invitations, departments,
opt-in contribution to k-anonymous statistics, read-only API keys). No value has yet been validated against a
reference device; camera PRV is never presented as ECG-derived HRV.

| Area | State |
|---|---|
| Architecture, Docker, Nginx, CI | ✅ Done |
| Database schema (21 tables) + Alembic migrations | ✅ Done |
| Authentication: register, login, logout, refresh rotation, email verification, password reset/change, session management | ✅ Done |
| Role-based access control (6 roles) and multi-tenant isolation | ✅ Done (tested) |
| Landing page (13 sections), legal pages (drafts) | ✅ Done |
| Dashboard (history, trends, date filters, value-status labels), settings, organization view | ✅ Done — empty until measurements exist |
| Account deletion, measurement-history deletion (GDPR) | ✅ Done |
| Subscription plans catalogue + provider abstraction | ✅ Catalogue; payments not connected |
| Webcam acquisition: permissions, live preview, face landmarks, skin regions, lighting / movement / position / FPS checks, timed acquisition with quality verdict — all in the browser | ✅ Phase 3 (Preview) |
| rPPG signal extraction: GREEN / CHROM / POS / ICA in the browser and in a Python reference engine (cross-validated to ~1e-14), live waveform, motion-artifact flags, CSV export, consented server reference check | ✅ Phase 4 (Preview · experimental) |
| Heart rate per algorithm (windowed spectral estimate, blind SNR, beat cross-check, confidence, explicit failure), live estimate, per-window chart, consented saving, consent management, dashboard history | ✅ Phase 5 (Preview · values *Estimated*) |
| PRV (mean IBI, SDNN, RMSSD, pNN50) with beat-timing-noise gate and noise floor; breathing rate from pulse amplitude and interval modulation (both must agree and exceed timing noise); interval chart, beats CSV, consented saving | ✅ Phase 6 (*Experimental*) |
| Professional workspace: participants (pseudonymous codes, encrypted identifiers), private consent links (participant gives / withdraws consent; withdrawal deletes their data), measuring participants, history, session comparison, CSV export, printable reports | ✅ Phase 7 (Preview) |
| Research workspace: re-analysis of the last recording or an imported samples file in the browser, adjustable parameters, colour traces, waveforms and spectra per algorithm, comparison table, exports | ✅ Phase 7 (Preview) |
| Enterprise workspace: email-bound invitations, roles, departments, members' opt-in contribution, anonymised statistics (per-person medians, groups of at least 5, banded counts, department breakdown, weekly trend), read-only API keys and external statistics endpoint | ✅ Phase 8 (Preview) |
| Branded PDF reports, billing provider, platform administration | ⏳ Phase 9 |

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

- **Backend (290 tests):** authentication flows, refresh-token rotation, rate limiting, RBAC, tenant isolation,
  measurement scoping, database integrity constraints (an `UNAVAILABLE` value cannot carry a number),
  encryption at rest, migration integrity; the signal engine (filters vs. SciPy, detrending, resampling,
  illumination compensation, motion detection, each algorithm's validation and recovery of synthetic pulses
  at 55–110 bpm with noise, jitter and darker skin tones, robustness to in-band light flicker, FastICA vs.
  scikit-learn, no fabricated signal from constant input, ICA non-convergence), heart rate (spectrum, peak
  leakage guard, SNR, peak detection vs. SciPy, window statuses, every failure path, noise never yields a
  value), PRV (index definitions, beat timing vs. ground truth, interval rejection, every gate, timing-noise
  estimate robust to breathing sidebands) and breathing rate (recovery 9–24 /min, no value without breathing,
  modulation size vs. timing noise), a check that the shared cross-validation fixtures still match the
  engine, the `/analysis/rppg` endpoint, measurement saving (consent, server-decided status — PRV and
  breathing always *Experimental* — rejected fields, plan limit, privacy), consent withdrawal, and the
  professional workspace (role guard, ownership, encryption at rest, no data or saving without the
  participant's consent, full consent-link lifecycle incl. expiry, replacement and withdrawal-deletes-data,
  export, deletion), and the enterprise workspace (invitation lifecycle and email binding, seats, last-admin
  protection, departments, opt-in contribution invisible to admins, suppression below 5 contributors per
  group and metric, per-person medians, sessions before opting in excluded, API key hashing, scope, expiry,
  revocation and tenant scoping, query strings dropped from access logs).
  Tests require PostgreSQL at `TEST_DATABASE_URL` (default `…/biovascular_test`, created automatically by
  the Compose database). **The test database is wiped on every run.**
- **Frontend (235 tests):** components, API client (refresh-and-retry), auth pages, routing guards, landing
  page, pricing, contact form, dashboard states; camera errors and permission handling, landmark geometry,
  skin-region pixel statistics, quality rules (poor lighting, movement, low FPS, partial / no / multiple
  faces), acquisition verdicts, the capture state machine, live and recorded heart rate, PRV and breathing
  card, saving with consent, consent withdrawal, the worker's third-party request guard, the professional
  workspace and consent page (token never in a URL path), saving to a participant record, the research
  workspace (samples-file round trip, parameter validation, no network use), the organization workspace
  (opt-in, suppressed and reported statistics, invitations, members, departments, API keys shown once) and the
  invitation page (token never in a URL path, sign-in returns to the invitation); and
  **cross-validation of the browser signal, heart-rate, PRV and breathing library against the Python/SciPy
  engine** on shared fixtures (`make fixtures` regenerates them). Calibrations are reproducible with
  `backend/scripts/calibrate_snr_threshold.py` and `backend/scripts/validate_prv_respiration.py`.

Any physiological values in tests are synthetic fixtures for software testing only.

## Project layout

```
backend/            FastAPI application
  app/core/         config, security, rate limiting, errors, request context
  app/models/       SQLAlchemy models (21 tables)
  app/schemas/      Pydantic request/response models
  app/services/     domain logic (auth, users, measurements, participants, organizations, org statistics,
                    API keys, billing, email, audit)
  app/signal/       rPPG reference engine (filters, preprocessing, motion, algorithms/, pipeline)
  app/api/v1/       REST routers
  alembic/          migrations (schema + plan catalogue seed)
  scripts/          signal cross-validation fixture generator
  tests/
frontend/           React SPA
  src/components/   design system (ui/), layouts, dashboard widgets, brand
  src/features/analysis/  camera, vision worker, quality checks, traces, signal/ (browser rPPG engine)
  src/features/{professional,research,organization}/  workspaces (API clients, components)
  src/pages/        landing, auth, app (dashboard/analysis/settings/organization/…), consent & join, legal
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
- Participants consent for themselves through a private link whose token lives in the URL fragment and request
  bodies only (never in a URL path, so never in server or proxy logs; stored as a SHA-256 hash). Professionals
  see a participant's data only while that consent is active; withdrawal deletes it.
- Organisations never see individual results. Members choose whether their saved results count toward
  anonymised statistics (only from that moment on); every figure combines at least 5 contributors, and nobody
  in the organisation can see who contributes. API keys are shown once, stored hashed, read statistics only,
  and go in a header; query strings are dropped from the Uvicorn and Nginx access logs.

See [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) for details.
