from __future__ import annotations

from fastapi import APIRouter

from app.api.deps import CurrentUser, DbSession
from app.schemas.billing import PlanOut, SubscriptionOut
from app.services import billing as svc

router = APIRouter(tags=["billing"])


@router.get("/plans", response_model=list[PlanOut], summary="Public subscription plans")
def list_plans(db: DbSession) -> list[PlanOut]:
    return svc.list_public_plans(db)


@router.get("/subscriptions/me", response_model=SubscriptionOut, summary="My current subscription")
def my_subscription(user: CurrentUser, db: DbSession) -> SubscriptionOut:
    return svc.get_current_subscription(db, user)
