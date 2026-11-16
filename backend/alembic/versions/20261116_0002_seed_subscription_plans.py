"""Seed the subscription plan catalogue.

Prices are indicative launch prices (USD, cents) and can be changed in a later
data migration. A NULL price means custom pricing ("contact sales"). Limits are
machine-readable and enforced by the application; ``null`` means unlimited.

Revision ID: 0002
Revises: 0001
"""

import uuid
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0002"
down_revision: str | None = "0001"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

PLANS = [
    {
        "code": "FREE",
        "name": "Free",
        "description": "Explore contactless pulse analysis with in-browser processing.",
        "audience": "PERSONAL",
        "price_monthly_cents": 0,
        "price_yearly_cents": 0,
        "features": [
            "10 analysis sessions per month",
            "30-day measurement history",
            "Basic dashboard",
            "In-browser processing: video never leaves your device",
        ],
        "limits": {
            "sessions_per_month": 10,
            "history_days": 30,
            "pdf_reports": False,
            "csv_export": False,
            "advanced_visualizations": False,
        },
        "sort_order": 10,
    },
    {
        "code": "PERSONAL",
        "name": "Personal",
        "description": "For individuals tracking their physiological signals over time.",
        "audience": "PERSONAL",
        "price_monthly_cents": 900,
        "price_yearly_cents": 9000,
        "features": [
            "Unlimited analysis sessions",
            "1-year measurement history",
            "Advanced visualizations",
            "PDF session reports",
        ],
        "limits": {
            "sessions_per_month": None,
            "history_days": 365,
            "pdf_reports": True,
            "csv_export": False,
            "advanced_visualizations": True,
        },
        "sort_order": 20,
    },
    {
        "code": "PREMIUM",
        "name": "Premium",
        "description": "Advanced personal analytics with extended exports.",
        "audience": "PERSONAL",
        "price_monthly_cents": 1900,
        "price_yearly_cents": 19000,
        "features": [
            "Everything in Personal",
            "Unlimited measurement history",
            "Advanced analytics and session comparison",
            "Extended CSV and PDF exports",
        ],
        "limits": {
            "sessions_per_month": None,
            "history_days": None,
            "pdf_reports": True,
            "csv_export": True,
            "advanced_visualizations": True,
        },
        "sort_order": 30,
    },
    {
        "code": "PROFESSIONAL",
        "name": "Professional",
        "description": "For practitioners working with consenting participants.",
        "audience": "PROFESSIONAL",
        "price_monthly_cents": 7900,
        "price_yearly_cents": 79000,
        "features": [
            "Participant management with consent tracking",
            "Professional PDF reports and CSV exports",
            "Team workspace (up to 5 seats)",
            "Session comparison per participant",
        ],
        "limits": {
            "sessions_per_month": None,
            "history_days": None,
            "participants": 200,
            "seats": 5,
            "pdf_reports": True,
            "csv_export": True,
            "advanced_visualizations": True,
        },
        "sort_order": 40,
    },
    {
        "code": "ENTERPRISE",
        "name": "Enterprise",
        "description": "Organization-wide deployments with aggregated, privacy-first reporting.",
        "audience": "ENTERPRISE",
        "price_monthly_cents": None,
        "price_yearly_cents": None,
        "features": [
            "Organization and department management",
            "Aggregated, anonymized organization reports",
            "API access",
            "Custom limits and data-residency options",
            "Data processing agreement (DPA)",
        ],
        "limits": {
            "sessions_per_month": None,
            "history_days": None,
            "seats": None,
            "api_access": True,
            "pdf_reports": True,
            "csv_export": True,
            "advanced_visualizations": True,
        },
        "sort_order": 50,
    },
]


def upgrade() -> None:
    table = sa.table(
        "subscription_plans",
        sa.column("id", sa.Uuid()),
        sa.column("code", sa.String()),
        sa.column("name", sa.String()),
        sa.column("description", sa.String()),
        sa.column("audience", sa.String()),
        sa.column("price_monthly_cents", sa.Integer()),
        sa.column("price_yearly_cents", sa.Integer()),
        sa.column("currency", sa.String()),
        sa.column("features", sa.JSON()),
        sa.column("limits", sa.JSON()),
        sa.column("is_public", sa.Boolean()),
        sa.column("is_active", sa.Boolean()),
        sa.column("sort_order", sa.Integer()),
    )
    op.bulk_insert(
        table,
        [{"id": uuid.uuid4(), "currency": "USD", "is_public": True, "is_active": True, **plan} for plan in PLANS],
    )


def downgrade() -> None:
    codes = [p["code"] for p in PLANS]
    op.execute(sa.text("DELETE FROM subscription_plans WHERE code IN :codes").bindparams(sa.bindparam("codes", codes, expanding=True)))
