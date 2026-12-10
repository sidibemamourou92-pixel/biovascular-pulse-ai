"""Which plan applies, and what it allows.

Every account and organisation keeps its Free subscription; a bought (``provider``) or
contract (``manual``) subscription takes precedence while it is live. When it ends — the
provider reports it cancelled, or a contract passes its end date — the Free plan applies
again automatically.
"""

from __future__ import annotations

import uuid
from datetime import UTC, datetime
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.billing import Subscription, SubscriptionPlan
from app.models.enums import SubscriptionStatus

LIVE_STATUSES = (SubscriptionStatus.ACTIVE, SubscriptionStatus.TRIALING, SubscriptionStatus.PAST_DUE)
FREE_PLAN_CODE = "FREE"
MANUAL_PROVIDER = "manual"


def _is_live(subscription: Subscription, now: datetime) -> bool:
    if subscription.status not in LIVE_STATUSES:
        return False
    # Contracts end on their end date; provider subscriptions are kept current by webhooks.
    return not (
        subscription.provider == MANUAL_PROVIDER
        and subscription.current_period_end is not None
        and subscription.current_period_end <= now
    )


def current_subscription(
    db: Session, *, user_id: uuid.UUID | None = None, organization_id: uuid.UUID | None = None
) -> Subscription | None:
    if (user_id is None) == (organization_id is None):
        raise ValueError("Pass exactly one of user_id or organization_id")
    owner = Subscription.user_id == user_id if user_id else Subscription.organization_id == organization_id
    now = datetime.now(UTC)
    rows = [
        s
        for s in db.scalars(
            select(Subscription).join(SubscriptionPlan).where(owner, Subscription.status.in_(LIVE_STATUSES))
        ).all()
        if _is_live(s, now)
    ]
    if not rows:
        return None
    rows.sort(key=lambda s: (s.plan.code != FREE_PLAN_CODE, s.created_at), reverse=True)
    return rows[0]


def free_plan(db: Session) -> SubscriptionPlan | None:
    return db.scalar(select(SubscriptionPlan).where(SubscriptionPlan.code == FREE_PLAN_CODE))


def organization_limits(db: Session, organization_id: uuid.UUID) -> tuple[dict[str, Any], Subscription | None]:
    subscription = current_subscription(db, organization_id=organization_id)
    if subscription is not None:
        return dict(subscription.plan.limits), subscription
    plan = free_plan(db)
    return (dict(plan.limits) if plan else {}), None


def organization_seat_limit(db: Session, organization_id: uuid.UUID) -> int | None:
    """Seats allowed: bought seats on seat-based plans, else the plan's fixed number (None: no limit)."""
    limits, subscription = organization_limits(db, organization_id)
    if limits.get("seat_based"):
        return subscription.seats if subscription is not None else 1
    seats = limits.get("seats")
    return int(seats) if seats is not None else None


def organization_has(db: Session, organization_id: uuid.UUID, feature: str) -> bool:
    limits, _ = organization_limits(db, organization_id)
    return limits.get(feature) is True
