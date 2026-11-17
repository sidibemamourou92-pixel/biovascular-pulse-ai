"""Anonymised organisation statistics and the consent to contribute to them.

Rules:

* Opt-in only. A member's saved measurements count toward their organisation's
  statistics only while their own ORGANIZATION_AGGREGATE consent for that
  organisation is active, and only sessions recorded after it was given.
  Nothing is copied: statistics are computed from the member's own history
  when viewed, so stopping (or leaving, or deleting the history) takes effect
  immediately.
* Nobody in the organisation can see who contributes: no endpoint returns it,
  and the consent's audit entry is not attached to the organisation.
* k-anonymity: every reported figure combines at least ``MIN_GROUP``
  contributors; smaller groups are suppressed. Each contributor counts once
  (the distribution is over each person's own median), and counts are given
  in bands so their changes do not reveal when one person joins or stops.
* Statistics describe groups. There is no per-person output, and the notes
  say the figures must not be used to evaluate individuals.
"""

from __future__ import annotations

import uuid
from collections import defaultdict
from dataclasses import dataclass, field
from datetime import UTC, date, datetime, timedelta
from itertools import pairwise

import numpy as np
from fastapi import Request
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models.enums import (
    ConsentType,
    MeasurementContext,
    MetricType,
    OrgMemberStatus,
    SessionStatus,
    ValueStatus,
)
from app.models.measurement import MeasurementSession, PhysiologicalMeasurement
from app.models.organization import Department, Organization, OrganizationMember
from app.models.professional import ConsentRecord
from app.models.user import User
from app.schemas.organization import ContributionOut, Distribution, GroupStatistics, StatisticsOut, WeeklyPoint
from app.services import consents
from app.services.audit import AuditAction, record_audit
from app.services.organizations import get_membership

MIN_GROUP = 5
_BAND_EDGES = (5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000)
_METRICS = {
    MetricType.HEART_RATE: "heart_rate_bpm",
    MetricType.PRV_RMSSD: "rmssd_ms",
    MetricType.RESPIRATORY_RATE: "breathing_per_min",
}

NOTES = [
    "Only members who chose to contribute are included, and only sessions they saved after choosing to.",
    "Each contributor counts once: figures are the median and interquartile range (25th–75th percentile) of "
    f"each contributor's own median. Groups with fewer than {MIN_GROUP} contributors are not shown.",
    "Heart rate is estimated from webcam video and has not been validated against a reference device.",
    "Pulse-rate variability (RMSSD) and breathing rate are experimental. Camera-derived pulse-rate variability "
    "is not ECG-derived heart-rate variability.",
    "These figures describe the group. They do not measure stress, health or performance and must not be used "
    "to evaluate, rank or monitor individuals. Not a medical device.",
]


def contribution_statements(organization_name: str) -> list[str]:
    """What a member agrees to; stored with the consent record as evidence."""
    return [
        f"Measurements you save from now on count toward anonymised statistics for {organization_name}: the "
        "median and range of heart rate, and of the experimental pulse-rate variability (RMSSD) and breathing "
        "rate.",
        f"Every figure combines at least {MIN_GROUP} contributing members; smaller groups are not shown. Your "
        f"individual results are never shown to {organization_name}, and nobody there can see whether you "
        "take part.",
        "If you belong to a department, statistics may be grouped by department, under the same minimum.",
        "Statistics are calculated from your saved history when they are viewed; nothing is copied. You can "
        "stop at any time, and your results are no longer included from that moment. Leaving the organisation "
        "or deleting your history has the same effect.",
        "The statistics describe the group. They must not be used to evaluate individuals, and they do not "
        "measure stress, health or performance.",
    ]


# --- contribution consent ------------------------------------------------------------------


def _active_contribution(db: Session, user_id: uuid.UUID, organization_id: uuid.UUID) -> ConsentRecord | None:
    return db.scalar(
        select(ConsentRecord).where(
            ConsentRecord.user_id == user_id,
            ConsentRecord.organization_id == organization_id,
            ConsentRecord.consent_type == ConsentType.ORGANIZATION_AGGREGATE,
            ConsentRecord.withdrawn_at.is_(None),
        )
    )


def _contribution_out(db: Session, user: User, org: Organization) -> ContributionOut:
    record = _active_contribution(db, user.id, org.id)
    return ContributionOut(
        contributing=record is not None,
        since=record.granted_at if record else None,
        history_enabled=consents.active_consent(db, user.id, ConsentType.CLOUD_MEASUREMENT_STORAGE) is not None,
        statements=contribution_statements(org.name),
    )


def get_contribution(db: Session, user: User, organization_id: uuid.UUID) -> ContributionOut:
    get_membership(db, user.id, organization_id)
    org = db.get(Organization, organization_id)
    assert org is not None
    return _contribution_out(db, user, org)


def set_contribution(
    db: Session, user: User, organization_id: uuid.UUID, contribute: bool, *, request: Request | None
) -> ContributionOut:
    get_membership(db, user.id, organization_id)
    org = db.get(Organization, organization_id)
    assert org is not None
    active = _active_contribution(db, user.id, organization_id)
    now = datetime.now(UTC)
    if contribute and active is None:
        record = ConsentRecord(
            consent_type=ConsentType.ORGANIZATION_AGGREGATE,
            user_id=user.id,
            organization_id=organization_id,
            policy_version=get_settings().policy_version,
            scope={"source": "organization_page", "statements": contribution_statements(org.name)},
            granted_at=now,
        )
        db.add(record)
        db.flush()
        # Deliberately not tagged with organization_id: a tenant-scoped audit view must not reveal who contributes.
        record_audit(
            db,
            AuditAction.CONSENT_GRANTED,
            request=request,
            actor_user_id=user.id,
            resource_type="consent",
            resource_id=record.id,
            details={"consent_type": ConsentType.ORGANIZATION_AGGREGATE.value},
        )
    elif not contribute and active is not None:
        active.withdrawn_at = now
        record_audit(
            db,
            AuditAction.CONSENT_WITHDRAWN,
            request=request,
            actor_user_id=user.id,
            resource_type="consent",
            resource_id=active.id,
            details={"consent_type": ConsentType.ORGANIZATION_AGGREGATE.value},
        )
    db.flush()
    return _contribution_out(db, user, org)


# --- statistics ------------------------------------------------------------------------------


def band(count: int) -> str | None:
    """Coarse count label, or ``None`` below the minimum group size."""
    if count < MIN_GROUP:
        return None
    for low, high in pairwise(_BAND_EDGES):
        if count < high:
            return f"{low}–{high - 1}"
    return f"{_BAND_EDGES[-1]}+"


def _distribution(person_medians: list[float]) -> Distribution | None:
    if len(person_medians) < MIN_GROUP:
        return None
    values = np.asarray(person_medians, dtype=float)
    p25, median, p75 = np.percentile(values, [25, 50, 75])
    return Distribution(
        median=round(float(median), 1),
        p25=round(float(p25), 1),
        p75=round(float(p75), 1),
        contributors_band=band(len(person_medians)) or "",
    )


@dataclass
class _Person:
    department_id: uuid.UUID | None
    since: datetime
    # metric -> [(started_at, value)]
    values: dict[MetricType, list[tuple[datetime, float]]] = field(default_factory=lambda: defaultdict(list))
    sessions: set[uuid.UUID] = field(default_factory=set)


def _load(db: Session, organization_id: uuid.UUID, start: datetime) -> dict[uuid.UUID, _Person]:
    contributors = db.execute(
        select(OrganizationMember.user_id, OrganizationMember.department_id, ConsentRecord.granted_at)
        .join(
            ConsentRecord,
            (ConsentRecord.user_id == OrganizationMember.user_id)
            & (ConsentRecord.organization_id == OrganizationMember.organization_id)
            & (ConsentRecord.consent_type == ConsentType.ORGANIZATION_AGGREGATE)
            & ConsentRecord.withdrawn_at.is_(None),
        )
        .where(
            OrganizationMember.organization_id == organization_id,
            OrganizationMember.status == OrgMemberStatus.ACTIVE,
        )
    ).all()
    people: dict[uuid.UUID, _Person] = {}
    for user_id, department_id, granted_at in contributors:
        since = max(granted_at, start)
        if user_id in people:  # only one active grant is created, but be robust to duplicates
            since = min(since, people[user_id].since)
        people[user_id] = _Person(department_id=department_id, since=since)
    if not people:
        return people

    rows = db.execute(
        select(
            MeasurementSession.id,
            MeasurementSession.user_id,
            MeasurementSession.started_at,
            PhysiologicalMeasurement.metric_type,
            PhysiologicalMeasurement.value,
        )
        .join(PhysiologicalMeasurement, PhysiologicalMeasurement.session_id == MeasurementSession.id)
        .where(
            MeasurementSession.user_id.in_(people.keys()),
            MeasurementSession.context == MeasurementContext.PERSONAL,
            MeasurementSession.status == SessionStatus.COMPLETED,
            MeasurementSession.started_at >= start,
            PhysiologicalMeasurement.metric_type.in_(_METRICS.keys()),
            PhysiologicalMeasurement.value.is_not(None),
            PhysiologicalMeasurement.value_status != ValueStatus.UNAVAILABLE,
        )
    ).all()
    for session_id, user_id, started_at, metric, value in rows:
        person = people[user_id]
        if started_at < person.since:
            continue  # recorded before this person chose to contribute
        person.values[metric].append((started_at, float(value)))
        person.sessions.add(session_id)
    return people


def _group(label: str, people: list[_Person]) -> GroupStatistics:
    with_data = [p for p in people if p.values.get(MetricType.HEART_RATE)]
    suppressed = len(with_data) < MIN_GROUP
    stats: dict[str, Distribution | None] = {}
    for metric, key in _METRICS.items():
        medians = [float(np.median([v for _, v in p.values[metric]])) for p in people if p.values.get(metric)]
        stats[key] = None if suppressed else _distribution(medians)
    return GroupStatistics(
        label=label,
        contributors_band=None if suppressed else band(len(with_data)),
        suppressed=suppressed,
        heart_rate_bpm=stats["heart_rate_bpm"],
        rmssd_ms=stats["rmssd_ms"],
        breathing_per_min=stats["breathing_per_min"],
    )


def _monday(d: date) -> date:
    return d - timedelta(days=d.weekday())


def _weekly(people: list[_Person], start: datetime, end: datetime) -> list[WeeklyPoint]:
    per_week: dict[date, dict[int, list[float]]] = defaultdict(lambda: defaultdict(list))
    for index, person in enumerate(people):
        for started_at, value in person.values.get(MetricType.HEART_RATE, []):
            per_week[_monday(started_at.astimezone(UTC).date())][index].append(value)
    points: list[WeeklyPoint] = []
    week = _monday(start.date())
    last = _monday(end.date())
    while week <= last:
        medians = [float(np.median(v)) for v in per_week.get(week, {}).values()]
        dist = _distribution(medians)
        points.append(
            WeeklyPoint(
                week_start=week.isoformat(),
                suppressed=dist is None,
                median=dist.median if dist else None,
                p25=dist.p25 if dist else None,
                p75=dist.p75 if dist else None,
                contributors_band=band(len(medians)) if dist else None,
            )
        )
        week += timedelta(days=7)
    return points


def compute_statistics(db: Session, organization_id: uuid.UUID, days: int) -> StatisticsOut:
    org = db.get(Organization, organization_id)
    assert org is not None
    end = datetime.now(UTC)
    start = end - timedelta(days=days)
    people = _load(db, organization_id, start)
    everyone = list(people.values())
    overall = _group(org.name, everyone)

    departments = db.scalars(
        select(Department).where(Department.organization_id == organization_id).order_by(Department.name)
    ).all()
    by_department: dict[uuid.UUID | None, list[_Person]] = defaultdict(list)
    for person in everyone:
        by_department[person.department_id].append(person)
    groups = [_group(d.name, by_department.get(d.id, [])) for d in departments]
    if departments:
        groups.append(_group("No department", by_department.get(None, [])))

    active_members = (
        db.scalar(
            select(func.count(OrganizationMember.id)).where(
                OrganizationMember.organization_id == organization_id,
                OrganizationMember.status == OrgMemberStatus.ACTIVE,
            )
        )
        or 0
    )
    with_data = [p for p in everyone if p.values.get(MetricType.HEART_RATE)]
    sessions = sum(len(p.sessions) for p in everyone)
    reportable = len(with_data) >= MIN_GROUP
    return StatisticsOut(
        organization_name=org.name,
        days=days,
        minimum_group_size=MIN_GROUP,
        active_members=active_members,
        contributors_band=band(len(with_data)) if reportable else None,
        sessions_band=band(sessions) if reportable else None,
        overall=overall,
        departments=groups,
        weekly_heart_rate=_weekly(everyone, start, end) if reportable else [],
        notes=NOTES,
    )


def statistics_for_member(db: Session, user: User, organization_id: uuid.UUID, days: int) -> StatisticsOut:
    get_membership(db, user.id, organization_id)
    return compute_statistics(db, organization_id, days)
