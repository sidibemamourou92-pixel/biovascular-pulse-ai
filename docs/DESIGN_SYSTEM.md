# Design system

Dark-first, scientific and calm. The data is the only loud element.

## Tokens (`frontend/src/index.css`)

| Token | Value | Use |
|---|---|---|
| `canvas` | `#071426` | Page background (brand primary background) |
| `surface` | `#0D1F35` | Cards, sidebar (brand secondary background) |
| `raised` | `#12294A` | Hover states, table headers, chips |
| `line` / `line-strong` | `#1E3553` / `#2A4669` | Hairline borders, gridlines |
| `ink` | `#FFFFFF` | Primary text |
| `muted` | `#91A4B7` | Secondary text (≥ 5.7:1 on every surface) |
| `cyan` | `#00D4FF` | Brand accent, primary actions, single chart series |
| `green` | `#20D6A1` | Reserved for positive status ("Measured", "Good quality", "Available") |
| `warning` | `#FFB547` | Experimental values, caution |
| `danger` | `#FF5B6E` | Errors, failed sessions, destructive actions |

> Avoid naming tokens after Tailwind utility keywords: a color named `base` collides with the
> `text-base` font-size utility.

Typography: **Space Grotesk** (display headings) and **Inter** (everything else, including numbers).
Fonts are self-hosted via Fontsource — no third-party font requests.

## Components (`frontend/src/components/ui`)

`Button` (primary / secondary / ghost / danger; `buttonClasses()` for links), `TextField`, `PasswordField`,
`SelectField`, `TextAreaField`, `Checkbox`, `Card`, `Badge`, `Alert`, `Dialog` (focus trap, Escape, focus
return), `EmptyState`, `Spinner`, `PasswordChecklist`, and the status badges below.

## Value status — always icon + label, never color alone

| Status | Badge | Meaning |
|---|---|---|
| `MEASURED` | green, check | Signal passed all quality checks |
| `ESTIMATED` | cyan, gauge | Reduced confidence; approximation |
| `EXPERIMENTAL` | amber, flask | Module under validation; not for decisions |
| `UNAVAILABLE` | grey, slash | No value; the UI shows "—", never a placeholder number |

## Charts

- One series per chart in cyan; daily min–max shown as a 10% band; 2px line, 8px markers with a 2px surface ring;
  hairline solid gridlines; crosshair tooltip; "Show as table" alternative on every chart.
- Date-range presets (Today / 7 / 30 / 90 days / Custom) sit in one row above everything they scope; on refetch
  the previous data stays visible at reduced opacity.
- **Palette check:** brand cyan and green fail as a categorical *pair* (normal-vision ΔE 13.7 < 15 against
  `#0D1F35`), so they must not be used as two series in one chart. Multi-series research charts (algorithm
  comparison, RGB traces) need a separately validated categorical palette — to be defined in phase 7.

### Pulse waveform

- Single series in cyan, 2px line, hairline grid at every 2–20 s and a zero line; possible motion artifacts
  shaded amber with a labelled key ("Possible motion artifact").
- No value axis and no per-point tooltip: waveforms are z-scores in arbitrary units, so individual values have
  no meaning to read. The exact data is available as CSV (signals and raw colour samples) — the table view.
- Always labelled *Experimental*, with the algorithm's reference and limitation, and the statement that no
  physiological value is derived.

### Heart rate

- The value is shown large only when the estimate passed every gate, always with its value-status badge
  (*Estimated*), quality badge and confidence; a failed estimate shows “—”, the *Unavailable* badge, the
  reason and what to change — never a number.
- Per-window chart: single cyan series of accepted windows only (rejected windows leave a gap), dashed muted
  reference line for the session estimate explained in the caption, tooltip with window, value, status and
  SNR; the table view lists every window with its status. With no accepted window, only the table is shown.
- The live value is labelled “Live estimate from the last 10 s” and is replaced by the rejection reason
  whenever the current window fails a check.

### Pulse-rate variability and breathing

- Card titled with an *Experimental* badge and the sentence that camera PRV is not ECG-derived HRV; every
  value tile carries its own value-status badge (*Experimental* / *Unavailable*).
- RMSSD is shown with the estimated beat-timing noise and the noise floor; a value at or below the floor is
  annotated “Within the noise floor”.
- Interval chart (tachogram): single cyan series of accepted intervals only (rejected ones leave a gap),
  y-axis in ms rounded to 50 ms steps, tooltip with beat time, interval and status; table view lists every
  interval; CSV of beats and intervals.
- Breathing shows the rate only when both indicators agree; otherwise the reason, what each indicator found
  (“no peak in range”, “too small compared with beat-timing noise”) and guidance.

### Professional and research workspaces

- Consent state is always icon + label (*Consent active*, *Awaiting consent*, *Invitation expired*,
  *Consent withdrawn*); data areas say plainly when they are not accessible without consent.
- The consent page lists exactly what the participant agrees to (the same statements are stored with the
  consent record) and requires an explicit tick before the button is enabled; withdrawal is confirmed in a
  dialog that states the data will be deleted.
- Reports print with a light, ink-friendly palette (CSS variables overridden under `@media print`, AA
  contrast), without app chrome, and without the participant's name unless explicitly included.
- Research charts are single-series small multiples (one per channel / algorithm) rather than multi-series
  charts, so no categorical palette is needed; dense series are thinned for display and exported in full.
  Non-default parameters are badged *Exploratory*.
- Organisation statistics: metric tiles show the median with its interquartile range ("middle half") and a
  banded contributor count, each with its value-status badge; a suppressed figure says why ("fewer than 5
  contributors") instead of showing a dash. The weekly trend is a single cyan median line over a 15% cyan
  interquartile band, with suppressed weeks left as gaps; with fewer than two reported weeks the table is shown
  instead of a lone point. Department figures are a table on wide screens and a stacked list on phones.
  Contribution is a deliberate opt-in (statements, tick, button); stopping is one click.

- Plans and billing: prices are shown with their interval (and "per seat" for Team); after checkout the page
  says it is *waiting for the payment provider* until the server has the confirmation — it never assumes
  success; when online payments are not configured, the page says so instead of showing buy buttons. Features
  missing from a plan are explained where they would be (PDF button, API keys) with a link to the plans.
- Branded PDF reports use a print palette: white paper, navy ink, a darker brand cyan (#0087A8) for lines and
  accents (the screen cyan is too light on white), amber for *Experimental*, grey for *Unavailable*; the logo
  mark and a cyan rule in the header, the "not a medical device" line and page numbers in the footer.
- Administration screens use the same components; destructive actions (suspend, revoke) require a reason or a
  confirmation and say what happens to the data.

## Honesty rules for UI copy

- Never show a physiological number that was not measured; illustrations are labelled "Illustration".
- Features that are not live are labelled *In development*; experimental modules that are live are labelled
  *Experimental preview*; partially
  released capabilities are labelled *Preview*; navigation entries for unreleased modules are visible but not
  interactive.
- Camera UI: quality indicators always pair an icon and a word (Good / Fair / Insufficient / Checking) with
  the meter; the positioning guide changes colour *and* its label; the preview states "Not recorded · stays
  on this device" whenever video is visible.
- Every surface that shows physiological information carries the medical disclaimer.
