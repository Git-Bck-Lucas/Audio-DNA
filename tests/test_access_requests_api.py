"""POST /access-requests: Anfrage auf einen Spotify-Platz."""
import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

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
    with Session(engine) as session:
        app.dependency_overrides[get_db] = lambda: session
        yield session
        app.dependency_overrides.clear()


async def post(data: dict):
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        return await client.post(URL, json=data)


@pytest.mark.asyncio
async def test_request_is_saved(db):
    response = await post({"name": " Anna ", "email": " anna@example.com "})

    assert response.status_code == 202
    saved = db.query(AccessRequest).one()
    assert (saved.name, saved.email, saved.status) == ("Anna", "anna@example.com", "open")


@pytest.mark.asyncio
@pytest.mark.parametrize("status", ["open", "active"])
async def test_duplicate_is_ignored_with_same_answer(db, status):
    first = await post(ANNA)
    db.query(AccessRequest).one().status = status
    db.commit()

    second = await post({**ANNA, "email": "Anna@Example.com"})

    assert (second.status_code, second.json()) == (first.status_code, first.json())
    assert db.query(AccessRequest).count() == 1


@pytest.mark.asyncio
async def test_removed_person_can_ask_again(db):
    await post(ANNA)
    db.query(AccessRequest).one().status = "removed"
    db.commit()

    await post(ANNA)

    assert db.query(AccessRequest).count() == 2


@pytest.mark.asyncio
async def test_bot_is_ignored_with_same_answer(db):
    response = await post({**ANNA, "website": "https://spam.example"})

    assert (response.status_code, response.json()) == (202, {"status": "received"})
    assert db.query(AccessRequest).count() == 0


@pytest.mark.asyncio
@pytest.mark.parametrize("bad", [
    {"name": "   "},
    {"name": "Anna\nBcc: x@example.com"},
    {"email": "anna"},
    {"email": "anna@example.com\nBcc: x@example.com"},
])
async def test_invalid_input_is_rejected(db, bad):
    response = await post({**ANNA, **bad})

    assert response.status_code == 422
    assert db.query(AccessRequest).count() == 0
