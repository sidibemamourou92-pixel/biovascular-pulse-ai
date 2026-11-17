# Architecture

## Overview

```
Browser (React SPA)
  │  HTTPS
  ▼
Nginx (web container)  ── static SPA, CSP & security headers, /api rate limit
  │  /api/*  (X-Forwarded-For/Proto, X-Request-ID)
  ▼
FastAPI (backend container, uvicorn workers)
  ├── PostgreSQL 16   (system of record)
  └── Redis 7         (shared rate-limit counters)
```

The browser talks to a single origin. In development the Vite dev server plays Nginx's role by proxying
`/api`, so cookie behaviour is identical in both environments.

## Backend layering

| Layer | Responsibility |
|---|---|
| `app/api/v1/*` | HTTP concerns only: parse, authorize, call a service, commit, shape the response |
| `app/api/deps.py` | DB session, authentication (`CurrentUser`, `CurrentAuth`), `require_roles(...)`, CSRF header check |
| `app/services/*` | Domain logic; every query that touches user or tenant data is scoped here |
| `app/models/*` | SQLAlchemy models; integrity rules live in the database as constraints |
| `app/core/*` | Configuration, security primitives, errors, rate limiting, request context |

Errors share one envelope: `{"error": {"code", "message", "details?"}, "request_id"}`.

## Authentication

1. `POST /auth/login` (or `/auth/register`) verifies credentials (Argon2id) and creates a `user_sessions`
   row holding a SHA-256 hash of a random refresh token.
2. The response body carries a 15-minute JWT access token (`sub`, `sid`, `role`, `aud`, `iss`); the refresh
   token is set as an `HttpOnly; SameSite=Strict; Path=/api/v1/auth` cookie (`Secure` in production).
3. The SPA keeps the access token **in memory only** and restores sessions on load with `POST /auth/refresh`.
4. Every authenticated request checks that the session (`sid`) is still active, so logout, password changes
   and remote session revocation take effect immediately.
5. Refresh tokens rotate on every use. The previous token stays valid for 60 s (configurable) *without*
   rotating again, so two tabs refreshing concurrently do not log the user out.
6. Cookie-authenticated endpoints (`/auth/refresh`, `/auth/logout`) also require the `X-BVP-Client: web`
   header — a CSRF defence in depth on top of `SameSite=Strict`.

Email verification and password reset use single-use tokens stored as SHA-256 hashes with expiry;
issuing a new token invalidates outstanding ones. Password reset revokes all sessions.

**External identity providers (e.g. Supabase Auth).** `users.auth_provider` / `external_auth_id` and a
nullable `hashed_password` are in place. Integrating an external provider means adding a verifier for its
JWTs (JWKS or shared secret) next to `decode_access_token` and mapping `sub` to `external_auth_id`; this is
not implemented yet.

## Authorization and multi-tenancy

- Roles: `SUPER_ADMIN`, `PERSONAL_USER`, `PROFESSIONAL`, `RESEARCHER`, `ENTERPRISE_ADMIN`, `ENTERPRISE_MEMBER`.
  Self-registration can only create the four non-administrative account types; `SUPER_ADMIN` is created
  with `python -m app.cli create-superadmin`.
- Environments shown in the UI are derived from the role (`ROLE_ENVIRONMENTS`), plus `ENTERPRISE` for anyone
  with an active membership of an enterprise organisation (people join by invitation with their existing
  account; their role does not change).
- **Tenant boundary = `organizations.id`.** Organisation-scoped rows carry `organization_id`. All access goes
  through `services/organizations.get_membership`, which requires an ACTIVE membership of the requesting user.
  Non-members get `404` so tenant existence is never disclosed; members without the admin role get `403` on
  admin endpoints.
- Personal measurements are scoped by the data subject (`measurement_sessions.user_id`). Professional and
  organisation access paths go through consent checks on `consent_records` (`PROFESSIONAL_ACCESS`,
  `ORGANIZATION_AGGREGATE`) rather than the personal helpers. No organisation path returns an individual's
  measurements.
- Tests: `backend/tests/test_tenant_isolation.py`, `backend/tests/test_enterprise.py`.

## Data model

20 tables, UUID primary keys, `created_at`/`updated_at` timestamps, deterministic constraint names.

| Domain | Tables |
|---|---|
| Identity | `users`, `user_sessions`, `auth_tokens` |
| Tenancy | `organizations`, `departments`, `organization_members`, `api_keys` |
| Professional / consent | `professional_profiles`, `participants`, `consent_records` |
| Measurements | `measurement_sessions`, `physiological_measurements`, `signal_quality_records` |
| Billing | `subscription_plans`, `subscriptions`, `payment_transactions` |
| Other | `generated_reports`, `audit_logs`, `contact_requests` |

Integrity rules enforced by the database:

- `physiological_measurements`: a value with status `UNAVAILABLE` **must** be `NULL`, and any other status
  **must** carry a value — the schema itself refuses invented numbers. `confidence ∈ [0, 1]`.
  `signal_source` distinguishes `CAMERA_RPPG` from `ECG`, so camera PRV can never be stored as ECG HRV.
- `participants`, `subscriptions`: exactly one owning scope (user **or** organisation).
- `consent_records`, `measurement_sessions`: always have a data subject.
- Enumerations are `VARCHAR + CHECK` (no PostgreSQL `ENUM` migrations needed to add values).

Deletion policies: personal data cascades from `users`; `audit_logs.actor_user_id` is `SET NULL` so the
security trail survives erasure without identifying the person; plans are `RESTRICT`.

Encryption at rest: `participants.display_name`, `contact_email`, `notes` and
`professional_profiles.license_number` use `EncryptedString` (Fernet, multi-key rotation). Disk-level
encryption of the PostgreSQL volume is expected from the hosting platform.

## Capture and face tracking (phase 3, implemented)

```
Camera (getUserMedia, 640×480 @ 30 fps, no audio)
  └─ <video> (local only, mirrored with CSS)
       └─ requestVideoFrameCallback → capture timestamp per camera frame
            └─ createImageBitmap → transferred to the vision Web Worker (one frame in flight; others dropped)
                 ├─ MediaPipe Face Landmarker (WASM; GPU or CPU delegate, chosen by benchmark)
                 ├─ geometry: bounding box, face width, head pose, partial visibility
                 ├─ skin ROIs: forehead + both cheeks (convex hulls of landmark sets)
                 └─ ROI pixel statistics (mean R/G/B, luma, clipped/dark fractions) + frame luma
            ◀─ FrameAnalysis (landmarks, ROIs, stats, timings) — the bitmap is closed in the worker
  └─ CaptureController (state machine, `frontend/src/features/analysis/controller.ts`)
       ├─ LiveQualityTracker → position / lighting / movement / frame-rate assessments (debounced) → readiness
       ├─ overlay canvas (landmarks, ROIs) drawn per frame without React re-renders
       └─ AcquisitionRecorder → per-frame validity → acquisition-quality verdict
```

| Module | Responsibility |
|---|---|
| `camera.ts` | Permission query, device list, `openCamera()` with typed errors and constraint fallback |
| `frameSource.ts` | Per-camera-frame scheduling (`requestVideoFrameCallback`, rAF fallback), rate meters |
| `engine/vision.worker.ts` | Face Landmarker, adaptive delegate, ROI statistics |
| `engine/workerEngine.ts` | `VisionEngine` interface and the worker client |
| `geometry.ts`, `pixelStats.ts` | Pure geometry and pixel statistics (unit-tested) |
| `quality.ts` | Assessment rules and provisional thresholds (`QUALITY_THRESHOLDS`) |
| `acquisition.ts` | Recording statistics and verdict (`RECORDING_RULES`) |
| `controller.ts`, `useCapture.ts` | Session state machine; React binding with injectable dependencies |

**Self-hosted runtime.** `scripts/prepare-vision-assets.mjs` copies the ES-module WASM runtime from
`node_modules` and downloads the model once, pinned by SHA-256. Nginx serves `/vision/` with
`application/wasm` and gzip. The CSP allows `'wasm-unsafe-eval'` (WebAssembly compilation only — JavaScript
`eval` stays blocked) and `connect-src 'self'`, so the runtime cannot contact third parties.

**Processing modes.** Acquisition, face tracking and ROI statistics always run on the device (`BROWSER`).
From phase 4, pulse-signal extraction can run in the browser or — when a workspace enables `SERVER` mode —
on the backend from *derived colour traces only*. Raw frames never leave the device in either mode.

**Limits of this phase.** Head pose is estimated from 3D landmarks and is approximate (used only for
"face the camera" guidance). Quality thresholds are provisional and will be calibrated in phase 5.

## Pulse-signal extraction (phase 4, implemented)

```
per frame (worker)        skin-filtered mean RGB of forehead + cheeks, background RGB, face centre/width
        │                  (landmarks inferred every frame or every Nth frame, depending on device speed)
        ▼
traces (main thread)      TraceBuffer: 30 s live window + whole recording; derived numbers only, in memory
        ▼
pipeline (signal/)        split on tracking gaps > 250 ms → resample to 30 Hz → motion mask (head speed,
                          luma jumps) → illumination compensation (GREEN, ICA) → GREEN | CHROM | POS | ICA
                          → zero-phase Butterworth 0.7–4 Hz → orient (peaks = blood volume) → z-score
        ▼
UI                        live waveform (last 10 s, every 500 ms) · recorded signals · CSV export
```

| Browser (`frontend/src/features/analysis/signal/`) | Server (`backend/app/signal/`) |
|---|---|
| `filters.ts` — Butterworth design (bilinear, pre-warped) + `sosfiltfilt` | `filters.py` — SciPy `butter`/`sosfiltfilt` |
| `preprocessing.ts` — segments, resampling, smoothness-priors detrend (banded Cholesky), compensation | `preprocessing.py` — same, `solveh_banded` |
| `motion.ts` | `motion.py` |
| `algorithms.ts` — GREEN, CHROM, POS, ICA (FastICA, ZCA whitening, identity init) | `algorithms/*.py` — one module per algorithm |
| `pipeline.ts` | `pipeline.py` |

**Cross-validation.** `backend/scripts/generate_signal_fixtures.py` (`make fixtures`) runs every stage of the
Python engine on synthetic data with jitter, a tracking gap, light flicker and a shadow, and writes
`signal/__fixtures__/reference.json`; the frontend suite requires agreement to 1e-12 (1e-8 for iterative ICA).
SciPy is the gold standard for filter design; the in-house FastICA is checked against scikit-learn.

**Algorithm notes.** POS: overlap-add normalised by window count (documented deviation, so edges share the
interior scale). CHROM: periodic Hann, 50 % overlap; the first/last half-windows are not valid and are cropped.
ICA: component with the most prominent in-band periodogram peak; channels with no relative variation are
treated as empty so round-off residue can never become a signal. FastICA iterates to a per-component fixed
point (1 − |cos| < 1e-12, at most 500 iterations) and the *selected* component must have converged; otherwise
ICA reports `not_converged`. Without this rule, recordings whose other sources are Gaussian noise made
symmetric FastICA oscillate and the output chaotic (a 1e-14 relative input change moved it by up to 3.7
z-units), so browser and server could disagree. Every algorithm validates inputs (shape,
finite, duration, positive means) and outputs (finite, length); a failing algorithm is reported per
algorithm without failing the others.

**Processing modes.** `BROWSER` (default) computes everything on the device. The reference engine is exposed
as `POST /api/v1/analysis/rppg`: authenticated, rate-limited, requires `consent: true`, accepts derived
per-frame values only (schema has no field for images), at most 7,200 samples / 120 s, processes in memory and
stores nothing — only an audit event (`analysis.rppg_processed`, sample count, algorithms, `stored: false`).

## Heart rate and signal quality (phase 5, implemented)

```
pulse signal (one algorithm) + motion mask
   └─ 10 s windows, 1 s step
        motion fraction > 10 %            → window "motion"
        Hann periodogram, zero-padded to ≤ 0.005 Hz bins, in-band bins (0.7–4 Hz) + 0.3 Hz guard bands
        peak on a band edge / guard stronger → window "band_edge" (dominant component outside the range)
        blind SNR (de Haan & Jeanne 2013) < 1.5 dB → window "low_snr"
        otherwise                           → window "valid": rate = parabolically interpolated peak
   └─ session: duration ≥ 15 s · coverage (valid windows) ≥ 50 % · stability (valid windows within ±7 bpm of
      the median) ≥ 60 % · confidence ≥ 0.5  → heart rate = median of valid windows
   └─ cross-check: systolic peaks (scipy.signal.find_peaks rules, distance 1/4 Hz, prominence 0.5) → median
      inter-beat interval; disagreement > max(5 bpm, 5 %) multiplies confidence by 0.8
```

`confidence = 0.4·snr_score + 0.3·coverage + 0.3·stability` (× 0.8 without peak agreement), where
`snr_score` maps 1.5–6 dB to 0–1. Any failed gate returns **no value** and one of `insufficient_duration`,
`no_signal`, `excessive_motion`, `low_signal_quality`, `unstable_estimate`.

| Browser (`signal/`) | Server (`app/signal/`) |
|---|---|
| `spectrum.ts` — direct DFT on in-band and guard bins | `spectrum.py` — `numpy.fft.rfft` |
| `peaks.ts` — replica of `find_peaks(distance, prominence)` | `peaks.py` — SciPy |
| `heartRate.ts` — windows, gates, confidence, live window | `heart_rate.py` |

**Calibration** (`backend/scripts/calibrate_snr_threshold.py`, synthetic): on noise-only input the 99.9th
percentile of window SNR is 0.9–1.5 dB depending on the algorithm, hence the 1.5 dB threshold; 0 of 200
noise-only sessions were accepted by any algorithm. With a pulse, POS accepted 50/50 sessions at relative
amplitude ≥ 0.004 (mean absolute error 0.07–0.14 bpm) and 6/50 at 0.002; weaker pulses are rejected rather
than estimated. The other thresholds are engineering choices, provisional until validated with recordings
that have a contact-PPG or ECG reference.

**Status policy.** Accepted camera heart rates are stored as `ESTIMATED`; `MEASURED` is reserved until the
engine has been validated against a reference device. Failed estimates are stored (if the person saves them)
as `UNAVAILABLE` with a NULL value and the session as `FAILED` with the reason code — the database constraint
`value_matches_status` makes a value with `UNAVAILABLE` impossible.

**Saving (`POST /api/v1/measurements`).** Derived values only — the result, its confidence and per-window
quality; unknown fields are rejected (`extra="forbid"`), so the client cannot send images or choose a value
status. Requires an active `CLOUD_MEASUREMENT_STORAGE` consent, recorded on first save with `consent: true`
(policy version, time, audit event). Plan limits (`sessions_per_month`) are enforced. Withdrawing the consent
(`POST /users/me/consents/CLOUD_MEASUREMENT_STORAGE/withdraw`) also deletes the stored history, since that
consent is its only legal basis (GDPR art. 17(1)(b)).

**Third-party requests.** MediaPipe Tasks Vision 1.1.1 contains a usage logger that posts to
`odml.pa.googleapis.com` and cannot be disabled through its API. The vision worker installs a same-origin
`fetch` guard (`engine/networkGuard.ts`) so it is blocked in every environment; in production the CSP
(`connect-src 'self'`) blocks it as well.

**Limits.** Verified with synthetic traces and synthetic videos (72 and 96 bpm recovered at 72.0 and 96.0
bpm; static video → `no_signal`). Not yet validated on people: skin-tone, lighting and motion performance
must be measured on reference datasets before any value can be labelled `MEASURED`.

## Pulse-rate variability and breathing rate (phase 6, implemented, EXPERIMENTAL)

Computed after a recording, per algorithm, only when that algorithm's heart rate passed every gate
(`variability.py` / `variability.ts`, cross-validated on shared fixtures).

```
pulse signal ─┬─ band-pass ±0.6 Hz around the heart rate ── beats (find_peaks, refractory ½ period,
              │                                                sub-sample times)
              │                                                └─ intervals: motion overlap / out of band /
              │                                                   > 20 % from local median → rejected
              └─ spectrum around the heart rate ── beat-timing noise σ (median flank noise floor)

PRV:        gates: camera ≥ 25 fps · ≥ 30 s · σ ≤ 4 ms · ≤ 20 % rejected · ≥ 25 intervals
            indices: mean IBI, SDNN (≥ ~1 min), RMSSD, pNN50 (adjacent accepted intervals only)
            reported with σ and the RMSSD noise floor √6·1.7·σ
Breathing:  AM (beat amplitude) and FM (intervals) → 4 Hz → detrend → spectrum 8 /min … min(36, 0.45·HR)
            each valid if: no edge peak, ≥ 50 % of band power at the peak, component RMS ≥ 1.5 × its
            timing-noise floor (FM √2·1.7·σ, AM √2·σ·2π·f_HR); rate = mean if both valid and within 4 /min
```

**Calibration** (synthetic, `backend/scripts/validate_prv_respiration.py`): PRV error with low noise —
RMSSD p90 7–11 ms, SDNN p90 3.5–5.4 ms, mean IBI ~1 ms; noisier recordings are refused by the timing gate.
Breathing: 0 of 120 recordings without respiratory modulation reported a rate; with modulation, rates were
within 0.2 /min (36/40 accepted at low noise, fewer as beat-timing noise grows).

**Findings that shaped the method.** Peak timing on the 0.7–4 Hz signal had 48 ms beat-to-beat error at
moderate noise (RMSSD inflated 2–10×) → narrow-band timing and a timing-noise gate. The noise estimate's mean
counted physiological sidebands as noise → median. Slow non-respiratory oscillations (~0.1 Hz) looked like
breathing → band floor 8 /min. Periodic interference beating with the pulse (and a looped test video)
produced clean but small "breathing" peaks → minimum size relative to timing noise. Template-matching beat
timing was evaluated and not adopted.

**Known limits.** RMSSD reads high at low heart rates with strong respiratory amplitude modulation (band-pass
filtering converts AM into timing modulation; synthetic worst case +30 ms). AM is measured on the narrow-band
signal and is partly coupled to FM. Periodic interference (e.g. flicker) can still mimic breathing if it is
large. Frequency-domain PRV (LF/HF) needs minutes of data and is not computed. Nothing is validated on people.

**Storage.** `POST /measurements` accepts optional `prv` and `respiration` results; the server stores
`PRV_MEAN_IBI`, `PRV_SDNN`, `PRV_RMSSD`, `PRV_PNN50` (ms / %) and `RESPIRATORY_RATE` (breaths/min) as
`EXPERIMENTAL`, or `UNAVAILABLE` with a NULL value and the reason in `details`; it rejects PRV or breathing
values when the heart-rate estimate failed. Individual beat times are not stored.

## Professional workspace (phase 7, implemented)

Role `PROFESSIONAL`. Participants are owned by one professional (`participants.owner_user_id`), identified by a
pseudonymous code (generated `P-XXXXX` or chosen); name, email and notes are optional and Fernet-encrypted.

```
professional ── POST /participants ──▶ participant + invitation link  https://…/consent#<token>
                                                     │ (shown once; only SHA-256(token) stored)
participant (no account) ── /consent page ── POST /consent/view|accept|withdraw {token}
   accept   → consent_records(PROFESSIONAL_ACCESS, participant, granted_to = professional, policy version,
              statements shown) · participant ACTIVE
   withdraw → consent withdrawn · participant's measurement sessions deleted · link revoked · WITHDRAWN
professional ── POST /measurements {participant_id} ── allowed only with that active consent
             ── GET /participants/{id}/sessions | /sessions/{sid} | /export.csv ── same condition (else 403)
```

* **Token handling.** The token is in the URL fragment, which browsers never send to servers, and goes to the
  API only in JSON bodies — never in a URL path, so it cannot appear in Uvicorn or Nginx access logs (verified
  end to end: 0 occurrences in backend and Nginx logs). Links accept consent for 14 days; after acceptance
  the same link reviews or withdraws it. A new link replaces the previous one; while consent is active the
  new link cannot create a second consent.
* **Sessions for participants** are stored with `context = PROFESSIONAL`, `user_id = NULL`,
  `participant_id`, `conducted_by_id = professional`; they never appear in the professional's own history.
  The professional's own storage consent is not involved: the participant's consent is the legal basis.
* **Audit:** participant created/updated/deleted/invited, consent granted/withdrawn (by the participant),
  data exported.
* **UI:** participant list and detail (consent state, link replacement, notes, sessions, heart-rate trend,
  two-session comparison, CSV export), printable report (light print palette; name excluded by default),
  "Measuring for" selector in live analysis (participants with active consent only).

## Research workspace (phase 7, implemented)

Role `RESEARCHER`; entirely client-side (`features/research`). Input is the last recording of the tab (kept in
memory, lost on reload) or a "Raw colour samples (CSV)" export parsed in the browser. Parameters (band, filter
order, heart-rate window, window SNR threshold, PRV timing-noise limit, breathing depth ratio) are validated
against ranges; the defaults are the live-analysis settings and anything else is badged *Exploratory*.
Output: per-algorithm comparison, colour traces, waveforms with motion shading and power spectra as single-
series small multiples, and exports (signals, windows, beats, parameters JSON). No request is made to the API.

## Enterprise workspace (phase 8, implemented)

Any active member of an organisation sees its workspace; administration (`organization_members.role = ADMIN`)
manages invitations, members, departments and API keys. Nothing in this workspace gives access to a person's
measurements, and it contains no per-person scoring.

```
admin ── POST /organizations/{id}/invitations {email, role, department} ──▶ https://…/join#<token>
                                        (shown once · SHA-256(token) stored · email encrypted · 14 days)
invitee ── /join page ── POST /organization-invitations/view {token}            (public: org name, masked email)
        ── POST /organization-invitations/accept {token}   (signed in, verified email == invited email)
member  ── PUT /organizations/{id}/contribution {contribute}   → consent_records(ORGANIZATION_AGGREGATE)
members ── GET /organizations/{id}/statistics?days=30|90|365
tools   ── GET /org-api/statistics  with header X-API-Key: bvp_<prefix>_<secret>   (statistics:read only)
```

* **Invitations** are bound to an email address: accepting requires a signed-in account whose *verified*
  address matches (others get `invitation_email_mismatch`). Re-inviting an address replaces its pending link.
  Seats are enforced when the organisation's plan sets `limits.seats` (members + pending invitations); plans
  without a seat limit (the free plan, Enterprise) do not limit them until billing arrives in phase 9.
* **Members and departments.** Admins change roles and departments and remove members; an organisation always
  keeps one active admin (`last_org_admin`), and its only member cannot leave (`last_org_member`). Deleting a
  department clears it from members. Leaving or being removed withdraws the member's contribution consent.
* **Contribution is opt-in, per member and per organisation.** `ORGANIZATION_AGGREGATE` is granted and withdrawn
  only by the member (Organization page; it is listed in Settings). The statements shown are stored with the
  record. Only `PERSONAL` sessions the member saved **after** granting it count; nothing is copied —
  statistics are computed from the member's own history when viewed, so withdrawal, leaving or deleting the
  history takes effect immediately. No endpoint reveals who contributes, and the consent's audit entry is not
  tagged with the organisation (so a future tenant audit view cannot reveal it either).
* **k-anonymous statistics** (`services/org_statistics.py`, `MIN_GROUP = 5`): each contributor is reduced to
  their own median per metric, then the group reports median and 25th/75th percentile of those medians — one
  person counts once however often they measure. Every figure needs at least 5 contributors, per group and per
  metric (heart rate *Estimated*; RMSSD and breathing *Experimental*), otherwise it is suppressed with an
  explanation. Groups: the organisation, each department and "No department". Counts are banded (5–9, 10–19,
  …) so their changes do not reveal when one person starts or stops; periods are fixed (30/90/365 days) to
  limit differencing; the weekly heart-rate trend applies the same rule per week. Residual risk: an admin who
  repeatedly moves people between departments can try to difference a department's figures; department
  changes are audited, and figures remain medians over ≥ 5 people.
* **API keys**: `bvp_<10-char prefix>_<secret>`; the prefix (lookup) and SHA-256 of the whole key are stored,
  the key is shown once. Single scope `statistics:read`, optional expiry, at most 20 active per organisation,
  revocable; 60 requests/min per key plus a per-IP limit; `last_used_at` (1-minute granularity). The key goes
  in the `X-API-Key` header only — a key in the query string is refused, and query strings are dropped from
  both Uvicorn's and Nginx's access logs (`QueryStringRedactionFilter`, Nginx `log_format privacy`), so a key
  sent there by mistake is not logged. A key cannot call any other endpoint.
* **Audit:** invitation created/revoked, member joined/updated/removed/left, department created/updated/deleted,
  API key created/revoked.

## Plans and billing (phase 9, implemented)

```
user/org admin ── POST /billing/checkout {plan, interval, organization_id?, seats?} ──▶ provider Checkout URL
       (browser leaves the app; card data only on the provider's page)
provider ── POST /billing/webhooks/stripe (signed) ──▶ verify ── billing_events (once per event id)
       └─ re-read the subscription from the provider API ── upsert subscriptions / payment_transactions
user/org admin ── POST /billing/portal ──▶ provider Billing Portal (payment method, invoices, seats, cancel)
```

* **Provider interface** (`services/payment_provider.py`): `create_checkout`, `create_portal`,
  `retrieve_subscription`, `parse_event`. The Stripe adapter calls the REST API directly (no SDK), with an
  idempotency key per request, and returns provider-neutral types. Webhooks are verified with the endpoint's
  signing secret (HMAC-SHA256 over `"{t}.{payload}"`, 5-minute tolerance); each verified event id is stored in
  `billing_events`, so redelivery is a no-op. Subscription state is always re-read from the API, because events
  may arrive late or out of order. Prices that are not mapped to a plan (`STRIPE_PRICES`) change nothing.
* **What decides a plan** (`services/plans.py`): every account and organisation keeps its Free subscription; a
  live bought (`provider`) or contract (`manual`) subscription takes precedence. Live = active, trialing or
  past due (the provider retries failed payments); contracts end at their end date. Cancelling falls back to
  Free automatically.
* **Organisations**: per-seat plans (`limits.seat_based`: Team, Enterprise) allow the seats bought or
  contracted; other plans use `limits.seats` (Free: 10). Checkout refuses fewer seats than members plus pending
  invitations. Lowering seats never removes members; it blocks new invitations and acceptances. API keys need
  `limits.api_access` (Team, Enterprise) to be created and to work.
* **Who can buy what**: personal plans for personal accounts; professional plans also for professional and
  research accounts; organisation plans by the organisation's administrators. Enterprise members are covered by
  their organisation. A second paid subscription is refused (changes go through the billing portal). Enterprise
  (custom pricing) is quote-only; platform administrators assign it as a contract.
* **Configuration** comes from the environment only; staging/production refuse to start with a missing or
  test-mode key, a missing webhook secret or a non-HTTPS API base. Without a provider the checkout returns
  `billing_not_configured`, the webhook route returns 404 and the UI says online payments are not enabled.
* **Verified** against an in-memory fake (unit tests) and a local Stripe stand-in reproducing the same
  request/response shapes and signatures (end to end). Not yet verified against Stripe's own test mode.

## PDF reports (phase 9, implemented)

`services/pdf.py` (ReportLab, Bitstream Vera fonts bundled with it, light print palette) and
`services/reports.py`. Reports: personal history (`/reports/me.pdf?days=30|90|365`), a participant's sessions
(`/reports/participants/{id}.pdf`, requires the participant's active consent; name excluded unless
`include_name=true`) and organisation statistics (`/reports/organizations/{id}/statistics.pdf`, the same
k-anonymous output as the workspace). Each figure carries its value status, failed sessions are listed with
their reason and no value, and every report ends with the limitations and "not a medical device". Reports are
generated on demand, returned with `Cache-Control: no-store` and never stored; `generated_reports` records type,
scope, size and SHA-256 only. Available on plans with `limits.pdf_reports`; the browser's printable report stays
available to everyone.

## Platform administration (phase 9, implemented)

Role `SUPER_ADMIN` (created with `python -m app.cli create-superadmin`), `/api/v1/admin/*` and the
Administration page. Overview counts (accounts by role, organisations, paid subscriptions per plan, contracts,
payments in the last 30 days, platform totals of sessions and reports, open contact requests) and the payment
provider's status (enabled, webhook secret present, prices configured, recent events); accounts (search,
suspend with a reason — all sessions revoked — and reactivate; the last platform admin and oneself cannot be
suspended); organisations (suspend/reactivate, assign or end a contract plan with seats and an end date);
plan catalogue; audit log search; contact requests. Administrators never see measurements or reports, and the
audit view hides the actor of organisation-contribution consents (also excluded when filtering by person).
All administrative changes are audited with the administrator as actor.

## Security controls

| Control | Where |
|---|---|
| Security headers, CSP (`script-src 'self' 'wasm-unsafe-eval'`, `connect-src 'self'`), `Permissions-Policy: camera=(self)` | `infra/nginx/snippets/security-headers.conf`, API middleware |
| Rate limiting | Nginx (`/api/` burst), app-level per-IP and per-account (`app/core/rate_limit.py`, Redis in Compose) |
| Audit log | `app/services/audit.py` — auth events, profile changes, deletions, consents, organisation administration; IPs truncated (/24, /48) |
| Payment secrets | Provider keys server-side only, validated at start-up; webhooks signed, time-bounded and idempotent |
| Secrets never in URLs | Consent/invitation tokens in URL fragments and JSON bodies; API keys in a header; query strings dropped from Uvicorn and Nginx access logs |
| Input validation | Pydantic schemas; uniform 422 envelope with per-field details |
| Secure configuration | `Settings._validate_secure_configuration` blocks insecure staging/production start-up |
| Containers | Non-root backend user, unprivileged Nginx image, DB bound to localhost |

## Open items

- Research participants (RESEARCH_USE consent, studies) and organisation-owned participants.

- Validation of heart rate against reference datasets with contact-PPG/ECG ground truth (see roadmap).

- Verify the Stripe adapter against Stripe's test mode (keys and network access to api.stripe.com needed).
- Data-retention job honouring plan `history_days` and `users.measurement_retention_days`.
- Data export (GDPR art. 15/20) endpoint.
- External identity provider support (see Authentication).
