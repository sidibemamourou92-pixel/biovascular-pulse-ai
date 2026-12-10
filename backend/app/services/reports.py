"""Branded PDF reports: personal history, a participant's sessions, organisation statistics.

* Generated on demand and returned directly; the file is never stored. A row in
  ``generated_reports`` records that a report was produced (type, scope, size, SHA-256,
  parameters) without its content.
* Included in plans whose limits set ``pdf_reports`` (the browser's printable report stays
  available to everyone).
* The same honesty rules as the app: value statuses on every figure, failures shown
  as failures, PRV never called HRV, the limitations and "not a medical device" on
  every report. Organisation reports contain only the k-anonymous statistics.
"""

from __future__ import annotations

import hashlib
import statistics as stats
import uuid
from collections import defaultdict
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from fastapi import Request
from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.core.errors import ForbiddenError
from app.models.enums import MeasurementContext, MetricType, ReportFormat, ReportStatus, ReportType, ValueStatus
from app.models.measurement import MeasurementSession
from app.models.misc import GeneratedReport
from app.models.organization import Organization
from app.models.professional import Participant
from app.models.user import User
from app.services import billing, org_statistics, participants, pdf, plans
from app.services.audit import AuditAction, record_audit
from app.services.organizations import get_membership

MAX_TABLE_ROWS = 200

FAILURE_TEXT = {
    "insufficient_duration": "Recording too short for a heart-rate estimate",
    "no_signal": "No pulse signal found in the skin colour",
    "excessive_motion": "Too much movement during the recording",
    "low_signal_quality": "Pulse signal too weak or too noisy",
    "unstable_estimate": "Estimates varied too much to be reliable",
}

LIMITATIONS = [
    "Values are derived from webcam video (remote photoplethysmography). Heart rate is an estimate and has not "
    "been validated against a reference device.",
    "Pulse-rate variability (PRV) and breathing rate are experimental. Camera-derived pulse-rate variability is "
    "not ECG-derived heart-rate variability (HRV).",
    "A session that did not meet the signal-quality requirements has no value; it is listed as unavailable with "
    "the reason instead of an estimate.",
    "Lighting, movement, camera quality and skin tone can affect results. Results do not measure stress, health "
    "or performance.",
    "BioVascular Pulse AI is a wellness and research platform. It is not a medical device, does not provide a "
    "diagnosis and does not replace professional medical assessment.",
]

STATUS_LEGEND = (
    "Value statuses. Estimated: computed from a signal that passed the quality checks; an approximation. "
    "Experimental: from a module still under validation; not for decisions. Unavailable: no value, because the "
    "signal was insufficient."
)


def _zone(name: str | None) -> ZoneInfo:
    try:
        return ZoneInfo(name or "UTC")
    except (ZoneInfoNotFoundError, ValueError):
        return ZoneInfo("UTC")


def _require_plan(allowed: bool) -> None:
    if not allowed:
        raise ForbiddenError(
            "Branded PDF reports are not included in your current plan. The printable report in your browser is "
            "always available.",
            code="plan_upgrade_required",
        )


def _record(
    db: Session,
    report_type: ReportType,
    content: bytes,
    *,
    requested_by: User,
    request: Request | None,
    user_id: uuid.UUID | None = None,
    participant_id: uuid.UUID | None = None,
    organization_id: uuid.UUID | None = None,
    parameters: dict | None = None,
) -> None:
    report = GeneratedReport(
        report_type=report_type,
        format=ReportFormat.PDF,
        status=ReportStatus.READY,
        requested_by_id=requested_by.id,
        user_id=user_id,
        participant_id=participant_id,
        organization_id=organization_id,
        storage_key=None,  # never stored
        file_size_bytes=len(content),
        checksum_sha256=hashlib.sha256(content).hexdigest(),
        parameters=parameters or {},
    )
    db.add(report)
    db.flush()
    record_audit(
        db,
        AuditAction.REPORT_GENERATED,
        request=request,
        actor_user_id=requested_by.id,
        organization_id=organization_id,
        resource_type="participant" if participant_id else "report",
        resource_id=participant_id or report.id,
        details={"type": report_type.value, "format": "PDF", **(parameters or {})},
    )


# --- measurement reports (personal and participant) --------------------------------------------------


@dataclass
class _Row:
    started_at: datetime
    algorithm: str
    heart_rate: float | None
    hr_status: str
    quality: str | None
    rmssd: float | None
    breathing: float | None
    failure: str | None


def _rows(sessions: list[MeasurementSession]) -> list[_Row]:
    rows = []
    for s in sessions:
        by_metric = {m.metric_type: m for m in s.measurements}
        hr = by_metric.get(MetricType.HEART_RATE)
        rmssd = by_metric.get(MetricType.PRV_RMSSD)
        breathing = by_metric.get(MetricType.RESPIRATORY_RATE)
        quality = next((q for q in s.quality_records if q.window_start_s is None), None)
        rows.append(
            _Row(
                started_at=s.started_at,
                algorithm=s.algorithm,
                heart_rate=hr.value if hr and hr.value is not None else None,
                hr_status=(hr.value_status if hr else ValueStatus.UNAVAILABLE).value,
                quality=quality.quality_class.value.title() if quality else None,
                rmssd=rmssd.value if rmssd and rmssd.value is not None else None,
                breathing=breathing.value if breathing and breathing.value is not None else None,
                failure=FAILURE_TEXT.get(s.failure_reason or "", s.failure_reason),
            )
        )
    return rows


def _fmt(value: float | None, digits: int = 0) -> str:
    return "-" if value is None else f"{value:.{digits}f}"


def _measurement_document(
    *,
    label: str,
    title: str,
    subtitle: str,
    period: str,
    rows: list[_Row],
    zone: ZoneInfo,
    extra_notes: list[str] | None = None,
) -> pdf.Document:
    story = pdf.heading(title, subtitle, f"{period} · Times in {zone.key}")
    hr_values = [r.heart_rate for r in rows if r.heart_rate is not None]
    rmssd_values = [r.rmssd for r in rows if r.rmssd is not None]
    breathing_values = [r.breathing for r in rows if r.breathing is not None]
    story.append(
        pdf.tiles(
            [
                pdf.Tile("Sessions", str(len(rows)), f"{len(hr_values)} with a heart-rate value"),
                pdf.Tile(
                    "Heart rate",
                    f"{stats.median(hr_values):.0f} bpm" if hr_values else "Unavailable",
                    f"median · range {min(hr_values):.0f}–{max(hr_values):.0f} bpm"
                    if hr_values
                    else "no valid session",
                    "ESTIMATED" if hr_values else "UNAVAILABLE",
                ),
                pdf.Tile(
                    "PRV · RMSSD",
                    f"{stats.median(rmssd_values):.0f} ms" if rmssd_values else "Unavailable",
                    f"median of {len(rmssd_values)} session(s)" if rmssd_values else "quality gates not met",
                    "EXPERIMENTAL" if rmssd_values else "UNAVAILABLE",
                ),
                pdf.Tile(
                    "Breathing rate",
                    f"{stats.median(breathing_values):.1f} /min" if breathing_values else "Unavailable",
                    f"median of {len(breathing_values)} session(s)" if breathing_values else "quality gates not met",
                    "EXPERIMENTAL" if breathing_values else "UNAVAILABLE",
                ),
            ]
        )
    )

    story.append(pdf.section("Heart rate by day"))
    by_day: dict[str, list[float]] = defaultdict(list)
    for r in rows:
        if r.heart_rate is not None:
            by_day[r.started_at.astimezone(zone).date().isoformat()].append(r.heart_rate)
    if len(by_day) >= 2:
        days = sorted(by_day)
        points = [
            pdf.TrendPoint(
                datetime.fromisoformat(d).strftime("%b %d"),
                stats.median(by_day[d]),
                min(by_day[d]),
                max(by_day[d]),
            )
            for d in days
        ]
        story.append(pdf.trend_chart(points, unit="bpm", band_label="lowest-highest session of the day"))
    else:
        story.append(pdf.paragraph("The chart appears once heart-rate values exist on at least two days.", "small"))

    story.append(pdf.section("Sessions"))
    if not rows:
        story.append(pdf.paragraph("No sessions in this period.", "small"))
    else:
        shown = rows[:MAX_TABLE_ROWS]
        table_rows, muted = [], []
        for index, r in enumerate(shown):
            if r.heart_rate is None:
                muted.append(index)
                hr_cell = f"{pdf.status_markup('UNAVAILABLE')}<br/>{pdf.text(r.failure or 'Insufficient signal')}"
            else:
                hr_cell = f"<b>{r.heart_rate:.0f}</b> {pdf.status_markup(r.hr_status)}"
            table_rows.append(
                [
                    pdf.text(r.started_at.astimezone(zone).strftime("%Y-%m-%d %H:%M")),
                    pdf.text(r.algorithm),
                    hr_cell,
                    pdf.text(r.quality or "-"),
                    pdf.text(_fmt(r.rmssd)),
                    pdf.text(_fmt(r.breathing, 1)),
                ]
            )
        story.append(
            pdf.data_table(
                [
                    "Date and time",
                    "Algorithm",
                    "Heart rate (bpm)",
                    "Signal quality",
                    "RMSSD (ms) *",
                    "Breathing (/min) *",
                ],
                table_rows,
                [1.35, 0.8, 1.6, 0.9, 0.9, 1.0],
                align_right=(4, 5),
                muted_rows=muted,
            )
        )
        footnote = "* Experimental. RMSSD is camera-derived pulse-rate variability, not ECG heart-rate variability."
        if len(rows) > MAX_TABLE_ROWS:
            footnote += f" Showing the {MAX_TABLE_ROWS} most recent of {len(rows)} sessions."
        story += [pdf.Spacer(1, 3), pdf.paragraph(footnote, "small")]

    story += [pdf.section("How to read this report"), pdf.paragraph(STATUS_LEGEND, "small"), pdf.Spacer(1, 4)]
    story.append(pdf.notes([*(extra_notes or []), *LIMITATIONS]))
    return pdf.Document(title=title, label=label, story=story)


def _sessions(db: Session, *criteria) -> list[MeasurementSession]:
    return list(
        db.scalars(
            select(MeasurementSession)
            .where(*criteria)
            .options(selectinload(MeasurementSession.measurements), selectinload(MeasurementSession.quality_records))
            .order_by(MeasurementSession.started_at.desc())
        ).all()
    )


def personal_report(db: Session, user: User, days: int, *, request: Request | None) -> tuple[bytes, str]:
    _require_plan(billing.user_has(db, user, "pdf_reports"))
    zone = _zone(user.timezone)
    end = datetime.now(UTC)
    start = end - timedelta(days=days)
    sessions = _sessions(
        db,
        MeasurementSession.user_id == user.id,
        MeasurementSession.context == MeasurementContext.PERSONAL,
        MeasurementSession.started_at >= start,
    )
    period = f"{start.astimezone(zone):%d %b %Y} – {end.astimezone(zone):%d %b %Y} ({days} days)"
    content = _measurement_document(
        label="Personal measurement report",
        title="Measurement report",
        subtitle=user.full_name,
        period=period,
        rows=_rows(sessions),
        zone=zone,
    ).render()
    _record(
        db,
        ReportType.PERIOD_SUMMARY,
        content,
        requested_by=user,
        request=request,
        user_id=user.id,
        parameters={"days": days, "sessions": len(sessions)},
    )
    return content, f"measurement-report-{end:%Y%m%d}.pdf"


def participant_report(
    db: Session, user: User, participant_id: uuid.UUID, include_name: bool, *, request: Request | None
) -> tuple[bytes, str]:
    participant: Participant = participants.owned_participant(db, user, participant_id)
    consent = participants.require_access(db, user, participant)  # 403 without the participant's active consent
    _require_plan(billing.user_has(db, user, "pdf_reports"))
    zone = _zone(user.timezone)
    sessions = _sessions(db, MeasurementSession.participant_id == participant.id)
    name, practice, _ = participants._professional_name(db, user)
    subject = participant.pseudonymous_code
    if include_name and participant.display_name:
        subject += f" · {participant.display_name}"
    first = min((s.started_at for s in sessions), default=None)
    period = (
        f"All sessions, {first.astimezone(zone):%d %b %Y} – {datetime.now(UTC).astimezone(zone):%d %b %Y}"
        if first
        else "No sessions yet"
    )
    content = _measurement_document(
        label="Participant measurement report",
        title=f"Measurement report - {participant.pseudonymous_code}",
        subtitle=f"{subject} · prepared by {name}{f' ({practice})' if practice else ''}",
        period=period,
        rows=_rows(sessions),
        zone=zone,
        extra_notes=[
            f"Recorded with the participant's consent given on {consent.granted_at.astimezone(zone):%d %b %Y} "
            f"(policy {consent.policy_version}). The participant can withdraw it at any time; their stored "
            "measurements are then deleted."
        ],
    ).render()
    _record(
        db,
        ReportType.PERIOD_SUMMARY,
        content,
        requested_by=user,
        request=request,
        participant_id=participant.id,
        parameters={"include_name": bool(include_name), "sessions": len(sessions)},
    )
    return content, f"report-{participant.pseudonymous_code}.pdf"


# --- organisation statistics ------------------------------------------------------------------------------


def _dist(d) -> str:
    return f"{d.median:g} ({d.p25:g}–{d.p75:g})" if d else "not shown"


def organization_report(
    db: Session, user: User, organization_id: uuid.UUID, days: int, *, request: Request | None
) -> tuple[bytes, str]:
    get_membership(db, user.id, organization_id)
    _require_plan(plans.organization_has(db, organization_id, "pdf_reports"))
    org = db.get(Organization, organization_id)
    assert org is not None
    out = org_statistics.compute_statistics(db, organization_id, days)
    minimum = out.minimum_group_size
    end = datetime.now(UTC)
    story = pdf.heading(
        "Anonymised statistics",
        out.organization_name,
        f"Last {days} days, to {end:%d %b %Y} · Groups under {minimum} contributors are not shown",
    )
    story.append(
        pdf.tiles(
            [
                pdf.Tile("Active members", str(out.active_members)),
                pdf.Tile("Contributors", out.contributors_band or f"fewer than {minimum}", "members who opted in"),
                pdf.Tile("Sessions in period", out.sessions_band or "-", "from contributors"),
            ]
        )
    )
    overall = out.overall
    story.append(pdf.section("Organisation"))
    if overall.suppressed:
        story.append(
            pdf.paragraph(
                f"Not enough contributors yet: figures appear once at least {minimum} members have chosen to "
                "contribute and saved a measurement in this period.",
            )
        )
    else:
        story.append(
            pdf.data_table(
                ["Measure", "Status", "Median (25th–75th percentile)", "Contributors"],
                [
                    [
                        pdf.text(label),
                        pdf.status_markup(status),
                        pdf.text(_dist(d)),
                        pdf.text(d.contributors_band if d else "-"),
                    ]
                    for label, status, d in (
                        ("Heart rate (bpm)", "ESTIMATED", overall.heart_rate_bpm),
                        ("PRV · RMSSD (ms)", "EXPERIMENTAL", overall.rmssd_ms),
                        ("Breathing rate (/min)", "EXPERIMENTAL", overall.breathing_per_min),
                    )
                ],
                [1.4, 0.9, 1.6, 0.8],
            )
        )
        reported = [w for w in out.weekly_heart_rate if not w.suppressed]
        story.append(pdf.section("Heart rate by week"))
        if len(reported) >= 2:
            story.append(
                pdf.trend_chart(
                    [
                        pdf.TrendPoint(datetime.fromisoformat(w.week_start).strftime("%b %d"), w.median, w.p25, w.p75)
                        for w in out.weekly_heart_rate
                    ],
                    unit="bpm",
                    band_label="25th–75th percentile",
                )
            )
            story.append(pdf.paragraph(f"Weeks with fewer than {minimum} contributors are left blank.", "small"))
        else:
            story.append(pdf.paragraph("The chart appears once at least two weeks can be reported.", "small"))
    if out.departments:
        story.append(pdf.section("By department"))
        rows, muted = [], []
        for index, g in enumerate(out.departments):
            if g.suppressed:
                muted.append(index)
                rows.append([pdf.text(g.label), pdf.text(f"fewer than {minimum} - not shown"), "", "", ""])
            else:
                rows.append(
                    [
                        pdf.text(g.label),
                        pdf.text(g.contributors_band or "-"),
                        pdf.text(_dist(g.heart_rate_bpm)),
                        pdf.text(_dist(g.rmssd_ms)),
                        pdf.text(_dist(g.breathing_per_min)),
                    ]
                )
        story.append(
            pdf.data_table(
                ["Department", "Contributors", "Heart rate (bpm)", "RMSSD (ms) *", "Breathing (/min) *"],
                rows,
                [1.3, 1.0, 1.3, 1.2, 1.2],
                muted_rows=muted,
            )
        )
        story.append(pdf.paragraph("* Experimental. Median, with the 25th–75th percentile in brackets.", "small"))
    story += [pdf.section("Notes"), pdf.notes(out.notes)]
    content = pdf.Document(
        title=f"Anonymised statistics - {out.organization_name}", label="Organisation statistics report", story=story
    ).render()
    _record(
        db,
        ReportType.ORGANIZATION_AGGREGATE,
        content,
        requested_by=user,
        request=request,
        organization_id=organization_id,
        parameters={"days": days},
    )
    return content, f"statistics-{org.slug}-{end:%Y%m%d}.pdf"


def reports_generated(db: Session) -> int:
    return db.scalar(select(func.count()).select_from(GeneratedReport)) or 0
