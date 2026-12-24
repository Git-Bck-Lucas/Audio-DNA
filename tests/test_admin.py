"""Verwaltung: Nur der Admin kommt hinein."""
from datetime import datetime, timezone
from unittest.mock import MagicMock, patch

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from backend.api.dependencies import get_admin_user, get_current_user
from backend.api.v1.admin import SPOTIFY_PLACES, router
from backend.config import settings
from backend.db.models import AccessRequest
from backend.db.session import get_db
from backend.main import app
from backend.services.pseudonymization import hash_spotify_id

URL = "/api/v1/admin/access-requests"


@pytest.fixture(autouse=True)
def db(monkeypatch):
    monkeypatch.setattr(settings, "ADMIN_SPOTIFY_ID", "admin-id")
    engine = create_engine(
        "sqlite://", poolclass=StaticPool, connect_args={"check_same_thread": False}
    )
    AccessRequest.__table__.create(engine)
    with Session(engine) as session:
        app.dependency_overrides[get_db] = lambda: session
        yield session
        app.dependency_overrides.clear()


def login_as(spotify_id: str) -> None:
    """Ersetzt nur den Login. Die Admin-Pruefung selbst laeuft echt."""
    user = MagicMock(
        spotify_id_hash=hash_spotify_id(spotify_id), created_at=datetime(2026, 12, 1, tzinfo=timezone.utc)
    )
    app.dependency_overrides[get_current_user] = lambda: user


async def post(path: str = "", json: dict | None = None):
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        return await client.post(URL + path, json=json)


def add(db, name: str, status: str = "open") -> int:
    request = AccessRequest(name=name, email=f"{name}@example.com", status=status)
    db.add(request)
    db.commit()
    return request.id


async def get(url: str = URL):
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        return await client.get(url)


@pytest.mark.asyncio
async def test_admin_sees_oldest_request_first(db):
    for name, day in [("Neu", 2), ("Alt", 1)]:
        db.add(AccessRequest(
            name=name, email=f"{name}@example.com",
            created_at=datetime(2026, 12, day, tzinfo=timezone.utc),
        ))
    db.commit()
    login_as("admin-id")

    response = await get()

    assert response.status_code == 200
    assert [(r["name"], r["email"], r["status"]) for r in response.json()] == [
        ("Alt", "Alt@example.com", "open"),
        ("Neu", "Neu@example.com", "open"),
    ]


@pytest.mark.asyncio
async def test_without_login_is_rejected():
    assert (await get()).status_code == 401


@pytest.mark.asyncio
async def test_other_user_is_rejected():
    login_as("jemand-anderes")
    assert (await get()).status_code == 403


@pytest.mark.asyncio
@pytest.mark.parametrize("spotify_id", ["admin-id", ""])
async def test_without_setting_nobody_is_admin(monkeypatch, spotify_id):
    monkeypatch.setattr(settings, "ADMIN_SPOTIFY_ID", "")
    login_as(spotify_id)
    assert (await get()).status_code == 403


def test_every_admin_route_is_protected():
    """Greift auch fuer Endpoints, die erst spaeter dazukommen."""
    assert router.routes
    for route in router.routes:
        assert get_admin_user in [d.call for d in route.dependant.dependencies], route.path


@pytest.mark.asyncio
@pytest.mark.parametrize("spotify_id, expected", [("admin-id", True), ("jemand-anderes", False)])
@patch("backend.api.v1.spotify.get_valid_access_token", side_effect=Exception("kein Spotify im Test"))
async def test_me_tells_frontend_who_is_admin(_, spotify_id, expected):
    login_as(spotify_id)
    assert (await get("/api/v1/spotify/me")).json()["is_admin"] is expected


@pytest.mark.asyncio
async def test_activate_and_remove(db):
    login_as("admin-id")
    request_id = add(db, "Anna")

    active = (await post(f"/{request_id}/activate")).json()
    assert active["status"] == "active"
    assert active["activated_at"] is not None
    assert active["removed_at"] is None

    removed = (await post(f"/{request_id}/remove")).json()
    assert removed["status"] == "removed"
    assert removed["removed_at"] is not None


@pytest.mark.asyncio
async def test_waiting_request_can_be_declined(db):
    login_as("admin-id")
    request_id = add(db, "Spam")

    assert (await post(f"/{request_id}/remove")).json()["status"] == "removed"


@pytest.mark.asyncio
@pytest.mark.parametrize("status, action", [
    ("active", "activate"), ("removed", "activate"), ("removed", "remove"),
])
async def test_wrong_status_changes_nothing(db, status, action):
    """Zum Beispiel ein Doppelklick oder ein alter Browser-Tab."""
    login_as("admin-id")
    request_id = add(db, "Anna", status)

    assert (await post(f"/{request_id}/{action}")).status_code == 409
    assert db.get(AccessRequest, request_id).status == status


@pytest.mark.asyncio
async def test_sixth_person_is_rejected(db):
    login_as("admin-id")
    for i in range(SPOTIFY_PLACES):
        add(db, f"Person{i}", "active")
    waiting = add(db, "Anna")

    by_button = await post(f"/{waiting}/activate")
    by_form = await post(json={"name": "Ben", "email": "ben@example.com"})

    for response in (by_button, by_form):
        assert (response.status_code, response.json()["detail"]) == (409, "no_place_free")
    assert db.query(AccessRequest).count() == SPOTIFY_PLACES + 1


@pytest.mark.asyncio
async def test_add_person_is_active_immediately(db):
    login_as("admin-id")
    person = {"name": "Ben", "email": "ben@example.com"}

    first = await post(json=person)
    second = await post(json=person)

    assert first.status_code == 201
    assert first.json()["status"] == "active"
    assert first.json()["activated_at"] is not None
    assert (second.status_code, second.json()["detail"]) == (409, "already_known")


@pytest.mark.asyncio
@pytest.mark.parametrize("path", ["", "/1/activate", "/1/remove"])
async def test_other_user_cannot_change_anything(db, path):
    add(db, "Anna")
    login_as("jemand-anderes")

    assert (await post(path, {"name": "Ben", "email": "ben@example.com"})).status_code == 403
    assert [r.status for r in db.query(AccessRequest)] == ["open"]


@pytest.mark.asyncio
async def test_unknown_request_is_404():
    login_as("admin-id")
    assert (await post("/999/activate")).status_code == 404
