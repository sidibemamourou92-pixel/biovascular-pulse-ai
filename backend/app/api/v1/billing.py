"""Plans, subscriptions, checkout, billing portal, payments and the payment provider's webhook."""

from __future__ import annotations

import uuid
from typing import Annotated

from fastapi import APIRouter, Header, Query, Request
from sqlalchemy.exc import IntegrityError

from app.api.deps import CurrentUser, DbSession
from app.core.rate_limit import enforce_rate_limit
from app.schemas.billing import (
    CheckoutIn,
    OrganizationBillingOut,
    PaymentOut,
    PlanOut,
    PortalIn,
    RedirectOut,
    SubscriptionOut,
)
from app.services import billing as svc

router = APIRouter(tags=["billing"])


@router.get("/plans", response_model=list[PlanOut], summary="Public subscription plans")
def list_plans(db: DbSession) -> list[PlanOut]:
    return svc.list_public_plans(db)


@router.get("/subscriptions/me", response_model=SubscriptionOut, summary="My current subscription")
def my_subscription(user: CurrentUser, db: DbSession) -> SubscriptionOut:
    return svc.get_current_subscription(db, user)


@router.post(
    "/billing/checkout",
    response_model=RedirectOut,
    summary="Start buying a plan; returns the payment provider's checkout page",
    description=(
        "The plan changes only once the provider confirms the payment (webhook). For an organisation, pass "
        "`organization_id` (administrators only) and the number of `seats`."
    ),
)
def checkout(data: CheckoutIn, request: Request, user: CurrentUser, db: DbSession) -> RedirectOut:
    enforce_rate_limit(f"billing:checkout:{user.id}", limit=20, window_seconds=3600)
    out = svc.start_checkout(db, user, data, request=request)
    db.commit()
    return out


@router.post(
    "/billing/portal",
    response_model=RedirectOut,
    summary="Open the payment provider's billing page (payment method, invoices, plan changes, cancellation)",
)
def portal(data: PortalIn, request: Request, user: CurrentUser, db: DbSession) -> RedirectOut:
    enforce_rate_limit(f"billing:portal:{user.id}", limit=30, window_seconds=3600)
    out = svc.open_portal(db, user, data.organization_id, request=request)
    db.commit()
    return out


@router.get("/billing/payments", response_model=list[PaymentOut], summary="Payment history")
def payments(
    user: CurrentUser, db: DbSession, organization_id: Annotated[uuid.UUID | None, Query()] = None
) -> list[PaymentOut]:
    return svc.list_payments(db, user, organization_id)


@router.get(
    "/billing/organizations/{organization_id}",
    response_model=OrganizationBillingOut,
    summary="An organisation's plan, seats and features (organisation administrators)",
)
def organization_billing(organization_id: uuid.UUID, user: CurrentUser, db: DbSession) -> OrganizationBillingOut:
    return svc.organization_billing(db, user, organization_id)


@router.post(
    "/billing/webhooks/stripe",
    summary="Stripe webhook (signed; called by Stripe only)",
    include_in_schema=False,
)
async def stripe_webhook(
    request: Request, db: DbSession, stripe_signature: Annotated[str | None, Header()] = None
) -> dict[str, str]:
    payload = await request.body()
    try:
        outcome = svc.handle_webhook(db, payload, stripe_signature)
        db.commit()
    except IntegrityError:
        # The same event processed concurrently: the other delivery recorded it.
        db.rollback()
        outcome = "duplicate"
    return {"received": "true", "outcome": outcome}
