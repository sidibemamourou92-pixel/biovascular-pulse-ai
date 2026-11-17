"""External, API-key authenticated access to an organisation's anonymised statistics.

Authenticate with the ``X-API-Key`` header (never a query parameter, so keys do
not end up in access logs). A key can read anonymised statistics only.
"""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, Header, Query, Request

from app.api.deps import DbSession
from app.core.rate_limit import enforce_rate_limit, rate_limit
from app.schemas.organization import StatisticsDays, StatisticsOut
from app.services import api_keys, org_statistics

router = APIRouter(prefix="/org-api", tags=["organization API (API key)"])


@router.get(
    "/statistics",
    response_model=StatisticsOut,
    summary="Anonymised organisation statistics",
    description=(
        "Requires an organisation API key with the `statistics:read` scope in the `X-API-Key` header. Returns "
        "the same k-anonymous statistics as the organisation workspace: groups with fewer than "
        f"{org_statistics.MIN_GROUP} contributing members are suppressed, and no individual data is available."
    ),
    dependencies=[Depends(rate_limit("org_api", limit=300, window_seconds=60))],
)
def read_statistics(
    request: Request,
    db: DbSession,
    x_api_key: Annotated[str | None, Header(alias="X-API-Key")] = None,
    days: Annotated[StatisticsDays, Query()] = StatisticsDays.D90,
) -> StatisticsOut:
    key = api_keys.authenticate(db, x_api_key, api_keys.SCOPE_STATISTICS)
    enforce_rate_limit(f"org_api:key:{key.id}", limit=60, window_seconds=60)
    out = org_statistics.compute_statistics(db, key.organization_id, int(days))
    db.commit()  # persists last_used_at
    return out
