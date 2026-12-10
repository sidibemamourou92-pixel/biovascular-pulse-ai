# Roadmap

| Phase | Scope | Status |
|---|---|---|
| 1 | Project setup, architecture, database, design system | ✅ Complete |
| 2 | Landing page, authentication, dashboards | ✅ Complete |
| 3 | Webcam acquisition and face detection (permissions, preview, positioning guide, landmarks, lighting/motion/FPS indicators) | ✅ Complete (released as *Preview*) |
| 4 | rPPG signal extraction (skin ROI, RGB traces, normalisation, GREEN/CHROM/POS/ICA modules with tests) | ✅ Complete (Preview · experimental) |
| 5 | Heart rate and signal quality (spectral estimate, peak detection, confidence, explicit failure) | ✅ Complete (Preview · values *Estimated*) |
| 6 | PRV (experimental) and respiratory estimate (experimental) | ✅ Complete (*Experimental*) |
| 7 | Professional workspace (participants, invitations, consent, reports) and research workspace (raw signals, FFT, algorithm comparison, CSV) | ✅ Complete (Preview) |
| 8 | Enterprise workspace (departments, members, aggregated anonymised statistics, API keys) | ✅ Complete (Preview) |
| 9 | Subscriptions & billing provider, PDF reports, administration | ✅ Complete (payments disabled until configured) |
| 10 | Security hardening, retention jobs, data export, load testing, deployment | Next |

## Phase 3 outcome

- Camera permission states handled: prompt, granted, denied (including browsers that report denial with other
  error names), no device, device busy, disconnected, insecure context, unsupported browser.
- MediaPipe Face Landmarker runs in a module Web Worker with adaptive GPU/CPU delegate selection
  (benchmarked at start-up; on GPU-less machines the CPU delegate was ~5× faster).
- Live indicators: face position (distance, centring, head pose, partial / multiple faces), lighting (dark,
  bright/clipped, backlit, uneven, dim), movement, camera and analysis frame rate; positioning guide; guidance.
- Timed acquisition (30 s / 1 min / 1.5 min) with progress, automatic stop (face lost 5 s, tab hidden, camera
  lost) and an acquisition-quality verdict. No physiological values are computed and nothing is stored.
- Verified in Chromium with fake-camera videos for every adverse condition, and behind Nginx with the
  production CSP; a network audit confirmed only same-origin requests and no uploads during capture.

## Phase 4 outcome

- **Acquisition:** skin colour is now sampled on every camera frame (30/s in testing) while landmark inference
  runs only as often as the device allows (15/s on the CPU path); skin-pixel filter (clipped/dark luma and
  chromaticity distance to a per-person reference, 96 % of region pixels kept on the test face); background
  colour for illumination compensation.
- **Pipeline** (identical in TypeScript and Python): segmentation on tracking gaps → uniform 30 Hz resampling →
  motion-artifact mask → background-referenced illumination compensation (GREEN, ICA) → algorithm →
  zero-phase Butterworth band-pass 0.7–4 Hz → orientation → z-score.
- **Algorithms:** GREEN, CHROM, POS, ICA (deterministic FastICA), each with input/output validation,
  documentation, tests; per-algorithm failures are reported without failing the others.
- **Cross-validation:** browser vs. SciPy reference agree to 1e-14–1e-16 (deterministic stages) and 1e-11 (ICA)
  on fixtures, and to ~1e-13 on real captured sessions via the reference check.
- **End-to-end:** synthetic pulse videos (72 and 96 bpm) captured through the fake camera were recovered at
  71.9 and 95.8 bpm by all four algorithms, in development and behind Nginx with the production CSP; a static
  video (no pulse) yields a flat signal from every algorithm. This check found and fixed a bug where ICA
  amplified floating-point residue into a fabricated waveform.
- **UI:** live 10-second waveform with algorithm selector and motion shading; recorded-signal view with CSV
  export (signals and raw colour samples); optional, consented server reference check. Nothing is stored.

## Phase 5 outcome

- **Heart rate** per algorithm: 10 s windows (1 s step), Hann periodogram with parabolic peak, blind SNR
  (de Haan & Jeanne 2013), out-of-band leakage guard, motion exclusion; session value = median of valid
  windows; gates on duration, coverage, stability and confidence; beat-interval cross-check. Identical in the
  browser and in Python (SciPy `find_peaks` replicated exactly); cross-validated on shared fixtures.
- **Explicit failure:** five reason codes, each with an explanation and guidance in the UI; no value is ever
  shown or stored for a failed estimate.
- **SNR threshold** (1.5 dB) calibrated on the noise-only null distribution; 0/200 noise sessions accepted.
- **UI:** live heart-rate window (shown only when the window passes the checks), recorded result with status,
  quality, confidence, SNR, coverage, stability, beat cross-check, per-window chart with table view, algorithm
  comparison, windows CSV; reference check compares heart rates too.
- **Persistence:** consented saving (`POST /measurements`), server-decided value status (`ESTIMATED` /
  `UNAVAILABLE`), plan monthly limit; consent records and withdrawal in Settings (withdrawal erases stored
  history); dashboard shows saved results and readable failure reasons.
- **Found and fixed by end-to-end testing:** MediaPipe's built-in usage logging to a Google endpoint (now
  blocked in the worker); non-reproducible ICA output when FastICA does not converge (now `not_converged`).
- **Verified** with synthetic videos in Chromium, in development and behind Nginx with the production CSP:
  72 → 72.0 bpm, 96 → 96.0 bpm (all algorithms), static → `no_signal`; browser and server heart rates agree
  to 0.01 bpm; no third-party requests; saved values appear on the dashboard as *Estimated*.

## Phase 6 outcome

- **PRV** (mean IBI, SDNN, RMSSD, pNN50) from narrow-band beat timing, with interval rejection, a spectral
  beat-timing-noise gate (4 ms) and a reported RMSSD noise floor; SDNN only for about one minute or more.
- **Breathing rate** from pulse-amplitude and beat-interval modulation; reported only when both are clear,
  larger than timing noise and agree within 4 /min; band 8 /min up to min(36, 0.45 × heart rate).
- Both always *Experimental*; explicit failure reasons with guidance; LF/HF not computed.
- **UI:** PRV and breathing card with interval chart (table view), noise floor, failure explanations, beats
  CSV; reference check compares RMSSD and breathing; saving stores them; dashboard tiles show them.
- **Verified** in Chromium (dev and behind Nginx with the production CSP) with a synthetic breathing video
  (truth RMSSD 46.4 ms, SDNN 38.5 ms, 15 /min → measured 46.9 ms, 38.1 ms, 15 /min, browser = server) and
  a video without variability or breathing (no breathing rate; RMSSD at the noise floor, flagged as such).
- **Found and fixed during the phase:** beat-timing noise inflating RMSSD; breathing sidebands counted as noise;
  slow oscillations and periodic interference read as breathing; intervals only checked for motion at their
  two beats.

## Phase 7 outcome

- **Professional workspace:** participants with pseudonymous codes and encrypted identifiers; private consent
  links (participant gives and withdraws consent without an account; withdrawal deletes their measurements);
  measuring participants from live analysis only with active consent; participant history, heart-rate trend,
  two-session comparison, CSV export, printable report.
- **Research workspace:** in-browser re-analysis of the last recording or an imported samples file with
  adjustable, validated parameters; comparison table, colour traces, waveforms, spectra; exports.
- **Verified** in Chromium in development and behind Nginx with the production CSP: complete consent
  lifecycle across two browser profiles, two 30 s sessions saved to a participant (72 bpm, PRV and breathing
  present), comparison, report (screen and print), CSV, withdrawal → data deleted and access refused; the
  consent token never appeared in backend or Nginx logs; research workspace made no API requests.
- **Found and fixed:** the dialog re-ran its focus logic on every render (typing jumped back to the first
  field); a nested component on the consent page remounted on each render; the print layout kept the hidden
  sidebar's grid column; CSV status column naming; PRV and breathing could never be reported for 30 s
  recordings (~29.9 s of signal vs. a 30 s minimum → minimum now 25 s).

## Phase 8 outcome

- **Organisation workspace:** email-bound invitations (link shown once, token in the URL fragment, verified
  matching email required), roles and departments with last-admin protection, removal and leaving, seat limits
  where the plan defines them.
- **Opt-in contribution** per member and organisation (`ORGANIZATION_AGGREGATE`), counting only sessions saved
  afterwards; nobody in the organisation can see who contributes.
- **k-anonymous statistics:** per-person medians, then median and interquartile range; minimum 5 contributors
  per group, metric and week; banded counts; fixed periods; department breakdown; weekly heart-rate trend.
- **API keys** (shown once, hashed, `statistics:read` only, expiry, revocation, per-key rate limit) and the
  external `GET /api/v1/org-api/statistics` endpoint.
- **Verified** in Chromium in development and behind Nginx with the production CSP, using synthetic test
  sessions only (9 members, 7 contributors, departments of 6 and 2): Legal (2 contributors) and "No
  department" suppressed, Operations and the organisation reported; median of per-person medians as expected;
  a non-contributor's sessions and sessions recorded before opting in excluded; opting out took effect
  immediately; the browser join flow (sign in → back to the invitation → join → opt in); API key reads exactly
  the workspace figures, refused without the header, in a query string, after revocation and on any other
  endpoint; no invitation token or key in backend or Nginx logs; no third-party requests; no horizontal
  scrolling at 390 px.
- **Found and fixed:** per-metric contributor counts were exact while group counts were banded (now banded);
  a key sent in a query string was refused but written to the access log (query strings are now dropped from
  both logs); a single reported week drew a lone point (the table is shown until two weeks exist).

## Phase 9 outcome

- **Billing:** Stripe Checkout and Billing Portal behind a provider interface (REST, no SDK); webhooks verified
  (HMAC, replay window), recorded once per event and applied by re-reading the subscription from the API;
  payment history with invoice links; a per-seat **Team** plan; seats and API access follow the plan bought;
  contract plans for organisations assigned by platform administrators. Disabled until keys and prices are
  configured, and the app says so.
- **Branded PDF reports** (ReportLab): personal history, participant (consent-checked, name off by default) and
  organisation statistics (k-anonymous output only); value statuses, failures and limitations on every report;
  generated on demand, never stored.
- **Platform administration:** overview counts and payment-provider status, accounts (suspend/reactivate),
  organisations (suspend, contracts), plan catalogue, audit log (contribution choices hidden), contact requests.
- **Verified** end to end with a local Stripe stand-in that reproduces the request/response shapes and webhook
  signatures (purchase, confirmation, invoice, failed renewal → past due, cancellation → Free, organisation seats
  and API access, refusal of forged webhooks, no secrets in logs or in the browser bundle), and behind Nginx with
  payments disabled (PDF download headers, admin area under the production CSP, no query strings in logs).
  **Not yet verified against Stripe itself** (no keys, and api.stripe.com is not reachable from the build
  environment).
- **Found and fixed:** clearing the seat field snapped back to the minimum (typing "3" gave "83"); a platform
  admin created with the CLI had no Free subscription (CLI fixed, migration backfills); a downgrade of 0005
  failed while Team subscriptions existed (it now keeps plans in use, and the upgrade is idempotent).

## Phase 10 entry notes

- Verify billing in Stripe test mode, then live; document the Billing Portal configuration used.
- Retention jobs honouring plan `history_days` and `users.measurement_retention_days`; GDPR export
  (art. 15/20) of an account's data.
- Security hardening: dependency and container scanning, CSP report-only monitoring, rate-limit review for
  webhooks and reports, step-up authentication for platform administrators, penetration test.
- Load testing (reports and statistics are computed on demand), backups and restore drills, deployment
  (TLS, secrets management, observability).
- Still open: validation against reference datasets, organisation-owned and research participants.

## Phase 9 entry notes (historical)

- Payment provider behind `PaymentProvider` (checkout, webhooks with signature verification, customer portal);
  secrets only in server configuration. Seat counts and API access then follow the purchased plan.
- Branded PDF reports (personal, participant, organisation statistics), generated without individual data for
  organisations.
- Platform administration for `SUPER_ADMIN` (accounts, organisations, plans, audit log search), with the same
  rule that organisation contribution is never exposed.
- Still open: organisation-owned participants and research participants (RESEARCH_USE consent), and validation
  against reference datasets.

## Phase 8 entry notes (historical)

- Enterprise: departments, member invitations, roles; aggregated and anonymised statistics only (minimum group
  size, no individual results without the member's own consent), API keys with scopes and rate limits.
- Organisation-owned participants and research participants (RESEARCH_USE consent) reuse the consent-link
  mechanism.
- Validation against reference datasets remains the main scientific open item.

## Phase 7 entry notes (historical)

- Professional workspace: participants (pseudonymous codes, encrypted identifiers already modelled),
  invitations, PROFESSIONAL_ACCESS consent records, sessions conducted for a participant, reports.
- Research workspace: expose what the engine already computes — raw colour traces, per-algorithm waveforms,
  spectra, windows, beats — with configurable parameters and CSV export; a validated categorical palette for
  multi-series charts (see DESIGN_SYSTEM).
- Validation remains the main scientific open item (reference datasets with contact ground truth; MAE/RMSE,
  Bland–Altman per algorithm, skin-tone group and lighting), now including PRV and breathing references
  (ECG or contact PPG, respiration belt or capnography).

## Phase 6 entry notes (historical)

- PRV from the detected beat times (sub-sample peak times are already computed): mean IBI, SDNN, RMSSD, pNN50
  only over artifact-free beat sequences, with outlier-interval rejection; always *Experimental*, always PRV.
- Respiratory rate from amplitude/frequency modulation of the pulse signal, with its own quality gate.
- Validation remains the main open item: obtain reference datasets with contact ground truth (e.g.
  UBFC-rPPG, PURE; check licences and consent terms), report MAE/RMSE and Bland–Altman per algorithm, skin-tone
  group and lighting; then recalibrate thresholds and decide whether any value may become `MEASURED`.
- Moving-head recordings cannot start an acquisition (the live movement check blocks it); motion handling
  inside a recording is covered by unit and fixture tests.

## Phase 5 entry notes (historical)

- Heart-rate estimation (Welch periodogram + peak interpolation; peak-to-peak as cross-check) on artifact-free
  windows; SNR as in de Haan & Jeanne 2013; confidence and the explicit-failure rule (no value below threshold).
- Validate against public reference datasets with contact-PPG ground truth (e.g. UBFC-rPPG, PURE — check
  licences), reporting MAE/RMSE per algorithm and per skin-tone group; calibrate the provisional thresholds.
- Persist consented results to `measurement_sessions` / `physiological_measurements` (`value_status`,
  `confidence`, `algorithm_version`, `processing_mode`) and feed the dashboard.
- The synthetic test videos are generated by a script kept outside the repository (it uses MediaPipe's sample
  portrait); consider adding a licence-clean synthetic face for CI end-to-end tests.

## Phase 4 entry notes (historical)

- `FrameAnalysis.roiStats` already carries per-region mean R/G/B for every analysed frame — the raw input
  for the colour traces.
- Decouple colour sampling from landmark inference: sample ROI colours on **every** camera frame using the
  latest landmarks, and run inference at a lower rate when the device is slow (analysis ran at ~20 fps on
  the CPU delegate in testing, below the 30 fps camera rate).
- Resample traces onto a uniform time base (frame timestamps are captured; jitter is reported).
- Add skin-pixel filtering inside ROIs (exclude hair, eyebrows, specular highlights).
- Implement GREEN / CHROM / POS / ICA in both TypeScript (browser) and Python (reference, research, tests),
  validated against each other on synthetic signals.
- Calibrate the provisional quality thresholds (`quality.ts`) against reference recordings.
