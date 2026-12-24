"""POST /access-requests: Anfrage auf einen Spotify-Platz."""
from unittest.mock import patch

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from backend.api import rate_limit
from backend.api.rate_limit import MAX_ACCESS_REQUESTS, WINDOW_SECONDS
from backend.db.models import AccessRequest
from backend.db.session import get_db
from backend.main import app

URL = "/api/v1/access-requests"
ANNA = {"name": "Anna", "email": "anna@example.com"}


@pytest.fixture
def db():
    # FastAPI fuehrt den Endpoint in einem anderen Thread aus. StaticPool sorgt dafuer,
    # dass dort dieselbe Datenbank im Speicher ankommt wie im Test.
    engine = create_engine(
        "sqlite://", poolclass=StaticPool, connect_args={"check_same_thread": False}
    )
    AccessRequest.__table__.create(engine)
    rate_limit._access_request_hits.clear()
    with Session(engine) as session:
        app.dependency_overrides[get_db] = lambda: session
        yield session
        app.dependency_overrides.clear()


@pytest.fixture(autouse=True)
def mock_notify():
    """Immer ersetzt, damit Tests nie echte Mails verschicken, auch mit gefuellter .env."""
    with patch("backend.api.v1.access_requests.notify_new_request") as mock:
        yield mock


async def post(data: dict, forwarded_for: str | None = None):
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        headers = {"X-Forwarded-For": forwarded_for} if forwarded_for else {}
        return await client.post(URL, json=data, headers=headers)


@pytest.mark.asyncio
async def test_request_is_saved(db, mock_notify):
    response = await post({"name": " Anna ", "email": " anna@example.com "})

    assert response.status_code == 202
    saved = db.query(AccessRequest).one()
    assert (saved.name, saved.email, saved.status) == ("Anna", "anna@example.com", "open")
    mock_notify.assert_called_once_with("Anna", "anna@example.com")


@pytest.mark.asyncio
@pytest.mark.parametrize("status", ["open", "active"])
async def test_duplicate_is_ignored_with_same_answer(db, mock_notify, status):
    first = await post(ANNA)
    db.query(AccessRequest).one().status = status
    db.commit()

    second = await post({**ANNA, "email": "Anna@Example.com"})

    assert (second.status_code, second.json()) == (first.status_code, first.json())
    assert db.query(AccessRequest).count() == 1
    mock_notify.assert_called_once()  # nur fuer die erste Anfrage


@pytest.mark.asyncio
async def test_removed_person_can_ask_again(db):
    await post(ANNA)
    db.query(AccessRequest).one().status = "removed"
    db.commit()

    await post(ANNA)

    assert db.query(AccessRequest).count() == 2


@pytest.mark.asyncio
async def test_bot_is_ignored_with_same_answer(db, mock_notify):
    response = await post({**ANNA, "website": "https://spam.example"})

    assert (response.status_code, response.json()) == (202, {"status": "received"})
    assert db.query(AccessRequest).count() == 0
    mock_notify.assert_not_called()


@pytest.mark.asyncio
@pytest.mark.parametrize("bad", [
    {"name": "   "},
    {"name": "Anna\nBcc: x@example.com"},
    {"email": "anna"},
    {"email": "anna@example.com,ben@example.com"},
    {"email": "anna,ben@example.com"},
    {"email": "anna@example.com\nBcc: x@example.com"},
])
async def test_invalid_input_is_rejected(db, bad):
    response = await post({**ANNA, **bad})

    assert response.status_code == 422
    assert db.query(AccessRequest).count() == 0


@pytest.mark.asyncio
async def test_limit_counts_per_visitor(db):
    for _ in range(MAX_ACCESS_REQUESTS):
        assert (await post(ANNA, "203.0.113.1")).status_code == 202

    assert (await post(ANNA, "203.0.113.1")).status_code == 429
    # Ein anderer Besucher ist davon nicht betroffen.
    assert (await post(ANNA, "203.0.113.2")).status_code == 202


@pytest.mark.asyncio
async def test_limit_ignores_faked_addresses(db):
    """Vorne steht, was der Besucher behauptet. Nur der letzte Eintrag ist von Caddy."""
    for i in range(MAX_ACCESS_REQUESTS):
        await post(ANNA, f"198.51.100.{i}, 203.0.113.1")

    assert (await post(ANNA, "198.51.100.99, 203.0.113.1")).status_code == 429


@pytest.mark.asyncio
async def test_limit_ends_and_forgets_addresses(db, monkeypatch):
    now = 1_000_000.0
    monkeypatch.setattr(rate_limit.time, "time", lambda: now)
    for _ in range(MAX_ACCESS_REQUESTS + 1):
        await post(ANNA, "203.0.113.1")

    now += WINDOW_SECONDS + 1
    assert (await post(ANNA, "203.0.113.2")).status_code == 202
    assert list(rate_limit._access_request_hits) == ["203.0.113.2"]
