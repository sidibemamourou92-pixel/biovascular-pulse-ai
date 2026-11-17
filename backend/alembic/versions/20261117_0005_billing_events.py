"""Billing: webhook event log (idempotency), invoice links, per-seat Team plan and plan limits
for seats and API access.

Seat and API-access limits now follow the plan an organisation holds:

* ``seat_based`` plans (Team, Enterprise) allow as many seats as were bought (``subscriptions.seats``);
* other plans use ``limits.seats`` (Free: 10 members, Professional: 5);
* ``api_access`` must be true for an organisation to create or use API keys.

Revision ID: 0005
Revises: 0004
Create Date: 2026-11-17 17:02:24.355860
"""

import json
import uuid
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0005"
down_revision: str | None = "0004"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

TEAM = {
    "code": "TEAM",
    "name": "Team",
    "description": "For organisations: departments, anonymised statistics and API access, billed per seat.",
    "audience": "ENTERPRISE",
    "price_monthly_cents": 600,
    "price_yearly_cents": 6000,
    "features": [
        "Organization workspace with departments",
        "Anonymised statistics from members who opt in",
        "Read-only API access to the statistics",
        "Branded PDF reports",
        "Billed per seat, 5 seats minimum",
    ],
    "limits": {
        "sessions_per_month": None,
        "history_days": None,
        "seat_based": True,
        "min_seats": 5,
        "max_seats": 500,
        "api_access": True,
        "pdf_reports": True,
        "csv_export": True,
        "advanced_visualizations": True,
    },
    "sort_order": 45,
}

# Keys added to existing plans' limits (merged into the JSON object).
LIMIT_PATCHES = {
    "FREE": {"seats": 10, "api_access": False},
    "PERSONAL": {"api_access": False},
    "PREMIUM": {"api_access": False},
    "PROFESSIONAL": {"api_access": False},
    "ENTERPRISE": {"seat_based": True, "min_seats": 1},
}


def upgrade() -> None:
    op.create_table(
        "billing_events",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("provider", sa.String(length=32), nullable=False),
        sa.Column("event_id", sa.String(length=255), nullable=False),
        sa.Column("event_type", sa.String(length=100), nullable=False),
        sa.Column("outcome", sa.String(length=255), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_billing_events")),
        sa.UniqueConstraint("provider", "event_id", name="uq_billing_events_provider_event"),
    )
    op.add_column("payment_transactions", sa.Column("invoice_url", sa.String(length=1000), nullable=True))

    # Idempotent: a downgrade keeps the Team plan while subscriptions still use it.
    op.execute(
        sa.text(
            """
            INSERT INTO subscription_plans (id, code, name, description, audience, price_monthly_cents,
                price_yearly_cents, currency, features, limits, is_public, is_active, sort_order, created_at, updated_at)
            VALUES (:id, :code, :name, :description, :audience, :monthly, :yearly, 'USD', CAST(:features AS jsonb),
                CAST(:limits AS jsonb), true, true, :sort_order, now(), now())
            ON CONFLICT (code) DO NOTHING
            """
        ).bindparams(
            id=uuid.uuid4(),
            code=TEAM["code"],
            name=TEAM["name"],
            description=TEAM["description"],
            audience=TEAM["audience"],
            monthly=TEAM["price_monthly_cents"],
            yearly=TEAM["price_yearly_cents"],
            features=json.dumps(TEAM["features"]),
            limits=json.dumps(TEAM["limits"]),
            sort_order=TEAM["sort_order"],
        )
    )
    for code, patch in LIMIT_PATCHES.items():
        op.execute(
            sa.text("UPDATE subscription_plans SET limits = limits || CAST(:patch AS jsonb) WHERE code = :code").bindparams(
                patch=json.dumps(patch), code=code
            )
        )
    # Accounts created with the command line (platform administrators) had no subscription row;
    # give every non-enterprise account without one the Free plan, as registration does.
    op.execute(
        sa.text(
            """
            INSERT INTO subscriptions (id, plan_id, user_id, status, billing_interval, seats, provider,
                                       cancel_at_period_end, created_at, updated_at)
            SELECT gen_random_uuid(), p.id, u.id, 'ACTIVE', 'NONE', 1, 'none', false, now(), now()
            FROM users u CROSS JOIN subscription_plans p
            WHERE p.code = 'FREE'
              AND u.role NOT IN ('ENTERPRISE_ADMIN', 'ENTERPRISE_MEMBER')
              AND NOT EXISTS (SELECT 1 FROM subscriptions s WHERE s.user_id = u.id)
            """
        )
    )


def downgrade() -> None:
    for code, patch in LIMIT_PATCHES.items():
        for key in patch:
            op.execute(
                sa.text("UPDATE subscription_plans SET limits = limits - :key WHERE code = :code").bindparams(
                    key=key, code=code
                )
            )
    # Keep the Team plan if subscriptions still use it (their history must stay valid).
    op.execute(
        sa.text(
            "DELETE FROM subscription_plans p WHERE p.code = 'TEAM' "
            "AND NOT EXISTS (SELECT 1 FROM subscriptions s WHERE s.plan_id = p.id)"
        )
    )
    op.drop_column("payment_transactions", "invoice_url")
    op.drop_table("billing_events")
