"""Professional workspace and participant consent links. All values are SYNTHETIC test data."""

from datetime import UTC, datetime, timedelta

import pytest
from sqlalchemy import select, text

from app.core.security import hash_token
from app.models.enums import ConsentType, MeasurementContext
from app.models.measurement import MeasurementSession
from app.models.misc import AuditLog
from app.models.professional import ConsentRecord, Participant, ParticipantInvitation
from app.services.email import get_email_backend
from tests.conftest import bearer, register
from tests.test_measurement_save import save_payload

URL = "/api/v1/participants"


@pytest.fixture
def pro(client):
    return bearer(register(client, "pro@example.com", account_type="PROFESSIONAL", full_name="Dr. Ada Example"))


def create(client, auth, **body):
    response = client.post(URL, headers=auth, json=body)
    assert response.status_code == 201, response.text
    return response.json()


def token_of(created: dict) -> str:
    url = created["invitation"]["url"] if "invitation" in created else created["url"]
    assert "/consent#" in url  # fragment: never sent to any server, never logged
    return url.split("#", 1)[1]


def accept(client, token):
    return client.post("/api/v1/consent/accept", json={"token": token, "confirm": True})


def test_requires_a_professional_account(client):
    personal = bearer(register(client, "personal@example.com"))
    assert client.get(URL, headers=personal).status_code == 403
    assert client.post(URL, headers=personal, json={}).status_code == 403


def test_creates_participant_with_pseudonymous_code_and_encrypted_identifiers(client, pro, db):
    created = create(client, pro, display_name="Jane Roe", contact_email="jane@example.com", birth_year=1985)
    p = created["participant"]
    assert p["pseudonymous_code"].startswith("P-") and len(p["pseudonymous_code"]) == 7
    assert p["display_name"] == "Jane Roe" and p["status"] == "INVITED" and p["consent"] is None
    assert p["session_count"] is None  # no access without consent
    assert p["invitation_pending"] is True
    raw = db.execute(text("SELECT display_name, contact_email FROM participants")).one()
    assert "Jane" not in raw[0] and "jane@" not in raw[1]  # Fernet ciphertext at rest
    token = token_of(created)
    stored = db.scalar(select(ParticipantInvitation))
    assert stored.token_hash == hash_token(token) and token not in stored.token_hash


def test_codes_are_unique_per_professional(client, pro):
    create(client, pro, pseudonymous_code="CLIENT-01")
    response = client.post(URL, headers=pro, json={"pseudonymous_code": "CLIENT-01"})
    assert response.status_code == 409
    other = bearer(register(client, "pro2@example.com", account_type="PROFESSIONAL"))
    create(client, other, pseudonymous_code="CLIENT-01")  # another professional may reuse it


def test_participants_are_private_to_their_professional(client, pro):
    pid = create(client, pro)["participant"]["id"]
    other = bearer(register(client, "pro2@example.com", account_type="PROFESSIONAL"))
    assert client.get(f"{URL}/{pid}", headers=other).status_code == 404
    assert client.get(f"{URL}/{pid}/sessions", headers=other).status_code == 404
    assert client.delete(f"{URL}/{pid}", headers=other).status_code == 404
    assert client.get(URL, headers=other).json() == []


def test_consent_link_shows_what_is_asked_without_identifying_the_participant(client, pro):
    created = create(client, pro, display_name="Jane Roe")
    view = client.post("/api/v1/consent/view", json={"token": token_of(created)}).json()
    assert view["status"] == "pending"
    assert view["professional_name"] == "Dr. Ada Example"
    assert view["participant_code"] == created["participant"]["pseudonymous_code"]
    assert "Jane" not in str(view)
    assert any("withdraw" in s for s in view["statements"])
    assert any("not a medical device" in s for s in view["statements"])


def test_no_data_access_or_saving_before_consent(client, pro):
    pid = create(client, pro)["participant"]["id"]
    response = client.get(f"{URL}/{pid}/sessions", headers=pro)
    assert response.status_code == 403 and response.json()["error"]["code"] == "participant_consent_required"
    saved = client.post("/api/v1/measurements", headers=pro, json=save_payload(participant_id=pid))
    assert saved.status_code == 403 and saved.json()["error"]["code"] == "participant_consent_required"


def test_full_consent_lifecycle(client, pro, db):
    created = create(client, pro)
    pid = created["participant"]["id"]
    token = token_of(created)

    assert client.post("/api/v1/consent/accept", json={"token": token, "confirm": False}).status_code == 422
    accepted = accept(client, token)
    assert accepted.status_code == 200 and accepted.json()["status"] == "active"
    assert accept(client, token).json()["status"] == "active"  # idempotent
    record = db.scalar(select(ConsentRecord).where(ConsentRecord.consent_type == ConsentType.PROFESSIONAL_ACCESS))
    assert str(record.participant_id) == pid and record.granted_to_user_id is not None
    assert record.scope["statements"] and record.policy_version

    detail = client.get(f"{URL}/{pid}", headers=pro).json()
    assert detail["status"] == "ACTIVE" and detail["consent"]["active"] is True and detail["session_count"] == 0
    assert detail["invitation_pending"] is False

    saved = client.post("/api/v1/measurements", headers=pro, json=save_payload(participant_id=pid))
    assert saved.status_code == 201, saved.text
    assert saved.json()["context"] == "PROFESSIONAL"
    stored = db.scalar(select(MeasurementSession))
    assert stored.user_id is None and str(stored.participant_id) == pid
    assert stored.context == MeasurementContext.PROFESSIONAL and stored.conducted_by_id is not None
    # Not part of the professional's own history.
    assert client.get("/api/v1/measurements", headers=pro).json()["total"] == 0

    sessions = client.get(f"{URL}/{pid}/sessions", headers=pro).json()
    assert sessions["total"] == 1 and sessions["items"][0]["heart_rate"]["value"] == 71.9
    sid = sessions["items"][0]["id"]
    assert client.get(f"{URL}/{pid}/sessions/{sid}", headers=pro).json()["id"] == sid
    assert client.get(f"{URL}/{pid}", headers=pro).json()["session_count"] == 1

    withdrawn = client.post("/api/v1/consent/withdraw", json={"token": token})
    assert withdrawn.status_code == 200 and withdrawn.json() == {"status": "withdrawn", "deleted_sessions": 1}
    assert db.scalars(select(MeasurementSession)).all() == []
    assert client.get(f"{URL}/{pid}/sessions", headers=pro).status_code == 403
    detail = client.get(f"{URL}/{pid}", headers=pro).json()
    assert detail["status"] == "WITHDRAWN" and detail["consent"]["active"] is False
    assert client.post("/api/v1/consent/view", json={"token": token}).json()["status"] == "withdrawn"
    assert client.post("/api/v1/consent/withdraw", json={"token": token}).status_code == 409
    assert accept(client, token).status_code == 409

    actions = db.scalars(select(AuditLog.action)).all()
    assert {"participant.created", "participant.invited", "consent.granted", "consent.withdrawn"} <= set(actions)

    # A new invitation asks again from scratch.
    again = client.post(f"{URL}/{pid}/invitations", headers=pro, json={}).json()
    assert client.post("/api/v1/consent/view", json={"token": token_of(again)}).json()["status"] == "pending"
    assert accept(client, token_of(again)).json()["status"] == "active"
    assert client.get(f"{URL}/{pid}", headers=pro).json()["status"] == "ACTIVE"


def test_new_link_while_active_replaces_the_private_link(client, pro):
    created = create(client, pro)
    pid = created["participant"]["id"]
    old = token_of(created)
    accept(client, old)
    new = token_of(client.post(f"{URL}/{pid}/invitations", headers=pro, json={}).json())
    assert client.post("/api/v1/consent/view", json={"token": new}).json()["status"] == "active"
    assert client.post("/api/v1/consent/view", json={"token": old}).json()["status"] == "revoked"
    assert accept(client, new).json()["status"] == "active"  # cannot consent twice
    assert client.post("/api/v1/consent/withdraw", json={"token": new}).status_code == 200


def test_expired_and_invalid_links(client, pro, db):
    created = create(client, pro)
    invitation = db.scalar(select(ParticipantInvitation))
    invitation.expires_at = datetime.now(UTC) - timedelta(minutes=1)
    db.flush()
    token = token_of(created)
    assert client.post("/api/v1/consent/view", json={"token": token}).json()["status"] == "expired"
    response = accept(client, token)
    assert response.status_code == 409 and response.json()["error"]["code"] == "consent_link_expired"
    assert client.post("/api/v1/consent/view", json={"token": "x" * 43}).status_code == 404
    assert client.post("/api/v1/consent/view", json={"token": "short"}).status_code == 422


def test_invitation_email(client, pro):
    create(client, pro, contact_email="jane@example.com", send_invitation_email=True)
    message = get_email_backend().outbox[-1]  # type: ignore[attr-defined]
    assert message.to == "jane@example.com"
    assert "/consent#" in message.text and "withdraw" in message.text


def test_only_professionals_measure_participants(client, pro):
    pid = create(client, pro)["participant"]["id"]
    personal = bearer(register(client, "personal@example.com"))
    response = client.post("/api/v1/measurements", headers=personal, json=save_payload(participant_id=pid))
    assert response.status_code == 403 and response.json()["error"]["code"] == "not_a_professional"
    other = bearer(register(client, "pro2@example.com", account_type="PROFESSIONAL"))
    assert client.post("/api/v1/measurements", headers=other, json=save_payload(participant_id=pid)).status_code == 404


def test_export_csv_contains_derived_values_only(client, pro, db):
    created = create(client, pro, display_name="Jane Roe")
    pid = created["participant"]["id"]
    accept(client, token_of(created))
    client.post("/api/v1/measurements", headers=pro, json=save_payload(participant_id=pid))
    response = client.get(f"{URL}/{pid}/export.csv", headers=pro)
    assert response.status_code == 200 and response.headers["content-type"].startswith("text/csv")
    body = response.text
    assert "Not a medical device" in body and "Jane" not in body
    header = next(line for line in body.splitlines() if line.startswith("session_id"))
    assert "heart_rate_bpm" in header and "prv_rmssd_ms" in header and "respiratory_rate_per_min" in header
    assert header.split(",").count("respiratory_rate_status") == 1 and "_per_status" not in header
    assert "71.9" in body
    assert "participant.data_exported" in db.scalars(select(AuditLog.action)).all()


def test_update_and_delete_participant(client, pro, db):
    created = create(client, pro)
    pid = created["participant"]["id"]
    accept(client, token_of(created))
    client.post("/api/v1/measurements", headers=pro, json=save_payload(participant_id=pid))
    updated = client.patch(f"{URL}/{pid}", headers=pro, json={"notes": "Prefers mornings"}).json()
    assert updated["notes"] == "Prefers mornings"
    assert client.patch(f"{URL}/{pid}", headers=pro, json={"pseudonymous_code": "X"}).status_code == 422
    assert client.delete(f"{URL}/{pid}", headers=pro).status_code == 204
    assert db.scalars(select(Participant)).all() == []
    assert db.scalars(select(MeasurementSession)).all() == []
    assert db.scalars(select(ConsentRecord).where(ConsentRecord.participant_id.is_not(None))).all() == []
