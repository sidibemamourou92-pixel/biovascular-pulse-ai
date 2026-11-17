from tests.conftest import bearer, register


def test_public_plan_catalogue(client):
    plans = client.get("/api/v1/plans").json()
    assert [p["code"] for p in plans] == ["FREE", "PERSONAL", "PREMIUM", "PROFESSIONAL", "TEAM", "ENTERPRISE"]
    enterprise = plans[-1]
    assert enterprise["price_monthly_cents"] is None  # custom pricing
    assert plans[0]["limits"]["sessions_per_month"] == 10


def test_personal_subscription_defaults_to_free(client):
    body = register(client, "sub@example.com")
    sub = client.get("/api/v1/subscriptions/me", headers=bearer(body)).json()
    assert sub["plan"]["code"] == "FREE"
    assert sub["scope"] == "USER"
    assert sub["status"] == "ACTIVE"
    assert sub["billing_enabled"] is False


def test_subscription_requires_auth(client):
    assert client.get("/api/v1/subscriptions/me").status_code == 401


def test_contact_request(client):
    payload = {
        "name": "Dr. Researcher",
        "email": "lab@university.example.org",
        "topic": "RESEARCH",
        "message": "We would like to evaluate the research workspace.",
        "consent": True,
    }
    assert client.post("/api/v1/contact", json=payload).status_code == 202
    assert client.post("/api/v1/contact", json={**payload, "consent": False}).status_code == 422
    assert client.post("/api/v1/contact", json={**payload, "message": "short"}).status_code == 422


def test_contact_is_rate_limited(client):
    payload = {"name": "Spam", "email": "s@example.com", "message": "Hello there, this is a test.", "consent": True}
    codes = [client.post("/api/v1/contact", json=payload).status_code for _ in range(6)]
    assert codes == [202] * 5 + [429]
