"""Test fixtures.

Tests run against PostgreSQL — the production database engine — at
``TEST_DATABASE_URL`` (default: the ``biovascular_test`` database on
localhost, as provided by ``docker compose up db``). The schema is rebuilt by
running the real Alembic migrations, and each test runs inside a transaction
that is rolled back afterwards. The test database is wiped on every run.

All physiological values created here are SYNTHETIC fixtures for software
testing only — they are not, and must never be presented as, human measurements.
"""

from __future__ import annotations

import os
import re
from collections.abc import Iterator
from datetime import UTC, datetime, timedelta
from pathlib import Path

# Configure the environment before the application is imported.
TEST_DATABASE_URL = os.environ.get(
    "TEST_DATABASE_URL", "postgresql+psycopg://biovascular:biovascular@localhost:5432/biovascular_test"
)
os.environ["DATABASE_URL"] = TEST_DATABASE_URL
os.environ["ENVIRONMENT"] = "test"
os.environ["EMAIL_BACKEND"] = "console"
os.environ["RATE_LIMIT_BACKEND"] = "memory"
os.environ["RATE_LIMIT_ENABLED"] = "true"
os.environ["COOKIE_SECURE"] = "false"

import pytest  # noqa: E402
from alembic.config import Config  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import text  # noqa: E402
from sqlalchemy.engine import Engine  # noqa: E402
from sqlalchemy.exc import OperationalError  # noqa: E402
from sqlalchemy.orm import Session  # noqa: E402

from alembic import command  # noqa: E402
from app.core.rate_limit import get_rate_limiter  # noqa: E402
from app.db.session import build_engine, get_db  # noqa: E402
from app.main import app  # noqa: E402
from app.models.enums import (  # noqa: E402
    MeasurementContext,
    MetricType,
    ProcessingMode,
    QualityClass,
    SessionStatus,
    SignalSource,
    ValueStatus,
)
from app.models.measurement import (  # noqa: E402
    MeasurementSession,
    PhysiologicalMeasurement,
    SignalQualityRecord,
)
from app.services.email import get_email_backend  # noqa: E402

BACKEND_DIR = Path(__file__).resolve().parents[1]
STRONG_PASSWORD = "Correct-Horse-42-Battery"
CLIENT_HEADERS = {"X-BVP-Client": "web"}


def alembic_config(connection) -> Config:
    cfg = Config(str(BACKEND_DIR / "alembic.ini"))
    cfg.set_main_option("script_location", str(BACKEND_DIR / "alembic"))
    cfg.attributes["connection"] = connection
    cfg.attributes["configure_logger"] = False
    return cfg


@pytest.fixture(scope="session")
def engine() -> Iterator[Engine]:
    if not TEST_DATABASE_URL.startswith("postgresql"):
        pytest.exit("TEST_DATABASE_URL must point to a PostgreSQL database.", returncode=2)
    eng = build_engine(TEST_DATABASE_URL)
    try:
        with eng.connect() as conn:
            conn.execute(text("SELECT 1"))
    except OperationalError as exc:
        pytest.exit(
            f"Cannot connect to the test database ({exc.orig}). Start PostgreSQL "
            "(e.g. `docker compose up -d db`) or set TEST_DATABASE_URL.",
            returncode=2,
        )
    with eng.begin() as conn:
        conn.execute(text("DROP SCHEMA public CASCADE"))
        conn.execute(text("CREATE SCHEMA public"))
        command.upgrade(alembic_config(conn), "head")
    yield eng
    eng.dispose()


@pytest.fixture
def db(engine: Engine) -> Iterator[Session]:
    connection = engine.connect()
    transaction = connection.begin()
    session = Session(
        bind=connection, join_transaction_mode="create_savepoint", expire_on_commit=False, autoflush=False
    )
    try:
        yield session
    finally:
        session.close()
        transaction.rollback()
        connection.close()


@pytest.fixture
def client(db: Session) -> Iterator[TestClient]:
    app.dependency_overrides[get_db] = lambda: db
    get_rate_limiter().reset()
    outbox = getattr(get_email_backend(), "outbox", None)
    if outbox is not None:
        outbox.clear()
    with TestClient(app, base_url="http://testserver") as c:
        yield c
    app.dependency_overrides.clear()


# ----------------------------------------------------------------- helpers


def last_email_token(path: str) -> str:
    """Extract the token from the most recent email linking to ``path``."""
    outbox = get_email_backend().outbox  # type: ignore[attr-defined]
    for message in reversed(outbox):
        match = re.search(rf"{re.escape(path)}\?token=([A-Za-z0-9_\-]+)", message.text)
        if match:
            return match.group(1)
    raise AssertionError(f"No email containing {path} found")


def register(
    client: TestClient,
    email: str,
    *,
    account_type: str = "PERSONAL",
    organization_name: str | None = None,
    password: str = STRONG_PASSWORD,
    full_name: str = "Test User",
) -> dict:
    payload = {
        "email": email,
        "password": password,
        "full_name": full_name,
        "account_type": account_type,
        "accept_terms": True,
    }
    if organization_name:
        payload["organization_name"] = organization_name
    response = client.post("/api/v1/auth/register", json=payload)
    assert response.status_code == 201, response.text
    return response.json()


def bearer(token_response: dict) -> dict[str, str]:
    return {"Authorization": f"Bearer {token_response['access_token']}"}


def make_synthetic_session(
    db: Session,
    user_id,
    *,
    started_at: datetime | None = None,
    status: SessionStatus = SessionStatus.COMPLETED,
    heart_rate: float | None = 68.0,
    hr_status: ValueStatus = ValueStatus.MEASURED,
    quality: QualityClass = QualityClass.GOOD,
) -> MeasurementSession:
    """Insert a SYNTHETIC measurement session (software-test fixture only)."""
    started_at = started_at or datetime.now(UTC) - timedelta(hours=1)
    session = MeasurementSession(
        context=MeasurementContext.PERSONAL,
        user_id=user_id,
        status=status,
        processing_mode=ProcessingMode.BROWSER,
        algorithm="POS",
        algorithm_version="test-fixture",
        started_at=started_at,
        ended_at=started_at + timedelta(seconds=60),
        duration_seconds=60.0,
        mean_frame_rate=30.0,
        failure_reason="Insufficient signal quality" if status == SessionStatus.FAILED else None,
        parameters={"synthetic_test_fixture": True},
    )
    db.add(session)
    db.flush()
    if status == SessionStatus.COMPLETED:
        db.add(
            PhysiologicalMeasurement(
                session_id=session.id,
                metric_type=MetricType.HEART_RATE,
                value=heart_rate if hr_status != ValueStatus.UNAVAILABLE else None,
                unit="bpm",
                value_status=hr_status,
                signal_source=SignalSource.CAMERA_RPPG,
                confidence=0.82 if hr_status != ValueStatus.UNAVAILABLE else None,
                algorithm="POS",
            )
        )
    db.add(SignalQualityRecord(session_id=session.id, quality_class=quality, overall_confidence=0.8))
    db.flush()
    return session
