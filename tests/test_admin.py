"""Verwaltung: Nur der Admin kommt hinein."""
from datetime import datetime, timezone
from unittest.mock import MagicMock, patch

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from backend.api.dependencies import get_admin_user, get_current_user
from backend.api.v1.admin import router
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
