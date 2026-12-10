"""Migration integrity: models and migrations must not drift, and the full
upgrade/downgrade cycle must work."""

from alembic.autogenerate import compare_metadata
from alembic.migration import MigrationContext
from sqlalchemy import create_engine, text

from alembic import command
from app.models import Base
from tests.conftest import TEST_DATABASE_URL, alembic_config


def test_models_match_migrations(engine):
    with engine.connect() as conn:
        context = MigrationContext.configure(conn, opts={"compare_type": True})
        diff = compare_metadata(context, Base.metadata)
    assert diff == [], f"Models and migrations differ: {diff}"


def test_upgrade_downgrade_roundtrip():
    """Run every migration up, down and up again in an isolated schema."""
    eng = create_engine(TEST_DATABASE_URL)
    with eng.connect() as conn:
        conn.execute(text("DROP SCHEMA IF EXISTS migration_roundtrip CASCADE"))
        conn.execute(text("CREATE SCHEMA migration_roundtrip"))
        conn.execute(text("SET search_path TO migration_roundtrip"))
        conn.commit()
        try:
            cfg = alembic_config(conn)
            command.upgrade(cfg, "head")
            command.downgrade(cfg, "base")
            command.upgrade(cfg, "head")
            conn.commit()
            count = conn.execute(text("SELECT count(*) FROM migration_roundtrip.subscription_plans")).scalar()
            assert count == 6  # five seeded plans + Team (0005)
        finally:
            conn.rollback()
            conn.execute(text("SET search_path TO public"))
            conn.execute(text("DROP SCHEMA IF EXISTS migration_roundtrip CASCADE"))
            conn.commit()
    eng.dispose()
