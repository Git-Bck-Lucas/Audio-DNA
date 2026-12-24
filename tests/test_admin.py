"""Verwaltung: Nur der Admin kommt hinein."""
from datetime import datetime, timedelta, timezone
from unittest.mock import MagicMock, patch

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import create_engine
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.ext.compiler import compiles
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from backend.api.dependencies import get_admin_user, get_current_user
from backend.api.v1.admin import SPOTIFY_PLACES, router
from backend.config import settings
from backend.db.models import AccessRequest, Analysis, StudyResponse, User
from backend.db.session import get_db
from backend.main import app
from backend.services.pseudonymization import hash_spotify_id

URL = "/api/v1/admin/access-requests"
NOW = datetime.now(timezone.utc)


@compiles(JSONB, "sqlite")
def jsonb_in_sqlite(*_, **__):
    """SQLite kennt kein JSONB. Fuer die Tests reicht dort normales JSON."""
    return "JSON"


@pytest.fixture(autouse=True)
def db(monkeypatch):
    monkeypatch.setattr(settings, "ADMIN_SPOTIFY_ID", "admin-id")
    engine = create_engine(
        "sqlite://", poolclass=StaticPool, connect_args={"check_same_thread": False}
    )
    for model in (User, Analysis, AccessRequest, StudyResponse):
        model.__table__.create(engine)
    with Session(engine) as session:
        app.dependency_overrides[get_db] = lambda: session
        yield session
        app.dependency_overrides.clear()


@pytest.fixture(autouse=True)
def mails():
    """Immer ersetzt, damit Tests nie echte Mails verschicken."""
    with (
        patch("backend.api.v1.admin.send_access_granted", return_value=True) as granted,
        patch("backend.api.v1.admin.send_access_ended", return_value=True) as ended,
    ):
        yield MagicMock(granted=granted, ended=ended)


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
    request = AccessRequest(
        name=name, email=f"{name}@example.com", status=status,
        activated_at=None if status == "open" else NOW - timedelta(days=5),
    )
    db.add(request)
    db.commit()
    return request.id


def add_user(db, spotify_id: str) -> int:
    user = User(
        spotify_id_hash=hash_spotify_id(spotify_id), access_token="a", refresh_token="r",
        token_expires_at=NOW + timedelta(hours=1),
    )
    db.add(user)
    db.commit()
    return user.id


def add_analysis(db, user_id: int, days_ago: int) -> None:
    db.add(Analysis(user_id=user_id, result={}, created_at=NOW - timedelta(days=days_ago)))
    db.commit()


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
@patch("backend.services.spotify_auth_service.get_valid_access_token", side_effect=Exception("kein Spotify im Test"))
async def test_me_tells_frontend_who_is_admin(_, spotify_id, expected):
    login_as(spotify_id)
    assert (await get("/api/v1/spotify/me")).json()["is_admin"] is expected


@pytest.mark.asyncio
async def test_activate_and_remove(db, mails):
    login_as("admin-id")
    request_id = add(db, "Anna")

    active = (await post(f"/{request_id}/activate")).json()
    assert active["status"] == "active"
    assert active["activated_at"] is not None
    assert active["removed_at"] is None
    assert active["mail_sent"] is True
    mails.granted.assert_called_once_with("Anna", "Anna@example.com")
    mails.ended.assert_not_called()

    removed = (await post(f"/{request_id}/remove")).json()
    assert removed["status"] == "removed"
    assert removed["removed_at"] is not None
    mails.ended.assert_called_once_with("Anna", "Anna@example.com")


@pytest.mark.asyncio
async def test_waiting_request_can_be_declined_without_mail(db, mails):
    login_as("admin-id")
    request_id = add(db, "Spam")

    declined = (await post(f"/{request_id}/remove")).json()
    assert (declined["status"], declined["mail_sent"]) == ("removed", None)
    mails.ended.assert_not_called()


@pytest.mark.asyncio
async def test_failed_mail_is_reported_but_change_stays(db, mails):
    mails.granted.return_value = False
    login_as("admin-id")
    request_id = add(db, "Anna")

    response = (await post(f"/{request_id}/activate")).json()

    assert (response["status"], response["mail_sent"]) == ("active", False)


@pytest.mark.asyncio
@pytest.mark.parametrize("status, action", [
    ("active", "activate"), ("removed", "activate"), ("removed", "remove"),
])
async def test_wrong_status_changes_nothing(db, mails, status, action):
    """Zum Beispiel ein Doppelklick oder ein alter Browser-Tab."""
    login_as("admin-id")
    request_id = add(db, "Anna", status)

    assert (await post(f"/{request_id}/{action}")).status_code == 409
    assert db.get(AccessRequest, request_id).status == status
    mails.granted.assert_not_called()
    mails.ended.assert_not_called()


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
async def test_add_person_is_active_immediately_without_mail(db, mails):
    login_as("admin-id")
    person = {"name": "Ben", "email": "ben@example.com"}

    first = await post(json=person)
    second = await post(json=person)

    assert first.status_code == 201
    assert first.json()["status"] == "active"
    assert first.json()["activated_at"] is not None
    assert (second.status_code, second.json()["detail"]) == (409, "already_known")
    mails.granted.assert_not_called()


@pytest.mark.asyncio
@pytest.mark.parametrize("path", ["", "/1/activate", "/1/remove", "/1/link"])
async def test_other_user_cannot_change_anything(db, path):
    add(db, "Anna")
    login_as("jemand-anderes")

    assert (await post(path, {"name": "Ben", "email": "ben@example.com"})).status_code == 403
    assert [r.status for r in db.query(AccessRequest)] == ["open"]


@pytest.mark.asyncio
async def test_unknown_request_is_404():
    login_as("admin-id")
    assert (await post("/999/activate")).status_code == 404


@pytest.mark.asyncio
@patch("backend.api.v1.admin.load_display_name", return_value="anna_spotify")
async def test_link_login_to_person(_, db):
    login_as("admin-id")
    add_user(db, "admin-id")  # der Admin selbst belegt keinen Platz
    user_id = add_user(db, "anna")
    request_id = add(db, "Anna", "active")

    logins = (await get("/api/v1/admin/logins")).json()
    assert [(l["user_id"], l["display_name"]) for l in logins] == [(user_id, "anna_spotify")]

    assert (await post(f"/{request_id}/link", {"user_id": user_id})).json()["linked"] is True
    assert (await get("/api/v1/admin/logins")).json() == []

    # Verklickt: Die Zuordnung laesst sich loesen, der Login ist dann wieder frei.
    assert (await post(f"/{request_id}/link", {"user_id": None})).json()["linked"] is False
    assert len((await get("/api/v1/admin/logins")).json()) == 1


@pytest.mark.asyncio
async def test_login_cannot_be_used_twice(db):
    login_as("admin-id")
    user_id = add_user(db, "anna")
    anna, ben = add(db, "Anna", "active"), add(db, "Ben", "active")
    await post(f"/{anna}/link", {"user_id": user_id})

    second = await post(f"/{ben}/link", {"user_id": user_id})

    assert (second.status_code, second.json()["detail"]) == (409, "login_not_available")


@pytest.mark.asyncio
async def test_only_analyses_since_activation_count(db):
    """Freigeschaltet vor 5 Tagen, siehe add()."""
    login_as("admin-id")
    user_id = add_user(db, "anna")
    request_id = add(db, "Anna", "active")

    add_analysis(db, user_id, days_ago=30)
    linked = (await post(f"/{request_id}/link", {"user_id": user_id})).json()
    assert linked["first_analysis_at"] is None

    add_analysis(db, user_id, days_ago=2)
    add_analysis(db, user_id, days_ago=1)
    [entry] = (await get()).json()
    assert entry["first_analysis_at"][:16] == (NOW - timedelta(days=2)).isoformat()[:16]
    assert entry["replaceable_from"][:16] == (NOW + timedelta(days=1)).isoformat()[:16]


@pytest.mark.asyncio
async def test_remove_deletes_only_tokens_of_that_person(db):
    login_as("admin-id")
    anna_user, ben_user = add_user(db, "anna"), add_user(db, "ben")
    anna = add(db, "Anna", "active")
    await post(f"/{anna}/link", {"user_id": anna_user})

    await post(f"/{anna}/remove")

    user = db.get(User, anna_user)
    assert (user.access_token, user.refresh_token, user.token_expires_at) == (None, None, None)
    assert db.get(User, ben_user).access_token == "a"


@pytest.mark.asyncio
async def test_only_ended_requests_can_be_deleted(db):
    login_as("admin-id")
    active, removed = add(db, "Anna", "active"), add(db, "Ben", "removed")

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        assert (await client.delete(f"{URL}/{active}")).status_code == 409
        assert (await client.delete(f"{URL}/{removed}")).status_code == 204

    assert [r.name for r in db.query(AccessRequest)] == ["Anna"]
