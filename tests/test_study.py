"""Big-Five-Test: Einwilligung, Speicherung und was beim Ende des Zugangs uebrig bleibt."""
import json
from datetime import datetime, timezone
from unittest.mock import patch

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import create_engine
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.ext.compiler import compiles
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from backend.api.dependencies import get_current_user
from backend.config import settings
from backend.db.models import AccessRequest, Analysis, StudyResponse, User
from backend.db.session import get_db
from backend.main import app
from backend.services import questionnaire_service
from backend.services.llm_personality_service import prompt_version
from backend.services.pseudonymization import hash_spotify_id

TRAITS = ["openness", "conscientiousness", "extraversion", "agreeableness", "neuroticism"]
URL = "/api/v1/study"


@compiles(JSONB, "sqlite")
def jsonb_in_sqlite(*_, **__):
    return "JSON"


@pytest.fixture(autouse=True)
def db(monkeypatch, tmp_path):
    """Eigener Fragebogen fuer die Tests, der echte liegt nicht im Repo."""
    file = tmp_path / "test.json"
    file.write_text(json.dumps({
        "name": "Testbogen", "intro": "Bitte antworten.", "scale": list("abcde"), "source": "Test",
        "items": [{"text": f"Frage {t}", "trait": t, "reversed": False} for t in TRAITS],
    }))
    monkeypatch.setattr(questionnaire_service, "QUESTIONNAIRE_FILE", file)
    monkeypatch.setattr(settings, "ADMIN_SPOTIFY_ID", "admin-id")
    engine = create_engine("sqlite://", poolclass=StaticPool, connect_args={"check_same_thread": False})
    for model in (User, Analysis, AccessRequest, StudyResponse):
        model.__table__.create(engine)
    with Session(engine) as session:
        app.dependency_overrides[get_db] = lambda: session
        yield session
        app.dependency_overrides.clear()


def login(db, spotify_id: str = "anna") -> User:
    user = db.query(User).filter(User.spotify_id_hash == hash_spotify_id(spotify_id)).first()
    if user is None:
        user = User(spotify_id_hash=hash_spotify_id(spotify_id), access_token="a", refresh_token="r")
        db.add(user)
        db.commit()
    app.dependency_overrides[get_current_user] = lambda: user
    return user


def add_analysis(db, user: User) -> int:
    analysis = Analysis(user_id=user.id, result={
        "personality": {
            **{t: {"score": 0.6, "confidence": "low", "reasoning": "geheim"} for t in TRAITS},
            "mode": "lucas", "prompt_version": "abc", "api_usage": {"model": "claude-opus-5-6"},
        },
        "sources": [], "analysis_details": {"top_artists": ["Björk"], "genres_found": ["trip hop"]},
    })
    db.add(analysis)
    db.commit()
    return analysis.id


def body(analysis_id: int, **changes) -> dict:
    return {"analysis_id": analysis_id, "answers": [1, 2, 3, 4, 5], "before_result": True, "consent": True, **changes}


async def call(method: str, path: str = "", json: dict | None = None):
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        return await client.request(method, URL + path if not path.startswith("/api") else path, json=json)


@pytest.mark.asyncio
async def test_answers_are_saved_with_app_scores(db):
    analysis_id = add_analysis(db, login(db))

    assert (await call("GET")).json()["answers"] is None
    assert (await call("POST", "/response", body(analysis_id))).status_code == 201
    assert (await call("GET")).json()["answers"] == [1, 2, 3, 4, 5]

    row = db.query(StudyResponse).one()
    assert row.app_scores == {t: 0.6 for t in TRAITS}
    assert (row.instrument, row.mode, row.model, row.prompt_version) == ("Testbogen", "lucas", "claude-opus-5-6", "abc")
    assert row.before_result is True


@pytest.mark.asyncio
@pytest.mark.parametrize("changes", [
    {"consent": False}, {"answers": [1, 2, 3, 4]}, {"answers": [1, 2, 3, 4, 6]}, {"answers": [0, 2, 3, 4, 5]},
])
async def test_without_consent_or_with_wrong_answers_nothing_is_saved(db, changes):
    analysis_id = add_analysis(db, login(db))
    assert (await call("POST", "/response", body(analysis_id, **changes))).status_code == 422
    assert db.query(StudyResponse).count() == 0


@pytest.mark.asyncio
async def test_missing_consent_is_rejected(db):
    data = body(add_analysis(db, login(db)))
    del data["consent"]
    assert (await call("POST", "/response", data)).status_code == 422


@pytest.mark.asyncio
async def test_only_own_analysis_counts(db):
    foreign = add_analysis(db, login(db, "ben"))
    login(db, "anna")
    assert (await call("POST", "/response", body(foreign))).status_code == 404


@pytest.mark.asyncio
async def test_second_answer_is_rejected(db):
    analysis_id = add_analysis(db, login(db))
    await call("POST", "/response", body(analysis_id))
    assert (await call("POST", "/response", body(analysis_id))).status_code == 409


@pytest.mark.asyncio
async def test_after_an_earlier_analysis_it_does_not_count_as_before_result(db):
    user = login(db)
    add_analysis(db, user)
    await call("POST", "/response", body(add_analysis(db, user)))
    assert db.query(StudyResponse).one().before_result is False


@pytest.mark.asyncio
async def test_withdraw_deletes_only_own_answers(db):
    for name in ("ben", "anna"):
        await call("POST", "/response", body(add_analysis(db, login(db, name))))

    assert (await call("DELETE", "/response")).status_code == 204

    assert (await call("GET")).json()["answers"] is None
    login(db, "ben")
    assert (await call("GET")).json()["answers"] == [1, 2, 3, 4, 5]


@pytest.mark.asyncio
async def test_without_file_there_is_no_test(db, monkeypatch, tmp_path):
    monkeypatch.setattr(questionnaire_service, "QUESTIONNAIRE_FILE", tmp_path / "fehlt.json")
    analysis_id = add_analysis(db, login(db))
    assert (await call("GET")).json() == {"questionnaire": None, "answers": None}
    assert (await call("POST", "/response", body(analysis_id))).status_code == 404


@pytest.mark.asyncio
@pytest.mark.parametrize("method, path", [("GET", ""), ("POST", "/response"), ("DELETE", "/response")])
async def test_login_is_required(method, path):
    assert (await call(method, path, body(1))).status_code == 401


@pytest.mark.asyncio
@patch("backend.api.v1.admin.send_access_ended", return_value=True)
async def test_end_of_access_deletes_profile_and_unlinks_answers(_, db):
    ben = login(db, "ben")
    add_analysis(db, ben)
    anna = login(db, "anna")
    await call("POST", "/response", body(add_analysis(db, anna)))
    request = AccessRequest(
        name="Anna", email="anna@example.com", status="active", user_id=anna.id,
        activated_at=datetime.now(timezone.utc),
    )
    db.add(request)
    db.commit()

    login(db, "admin-id")
    [entry] = (await call("GET", "/api/v1/admin/study")).json()
    assert entry["music"] == {"analysis_details": {"top_artists": ["Björk"], "genres_found": ["trip hop"]}}

    assert (await call("POST", f"/api/v1/admin/access-requests/{request.id}/remove")).status_code == 200

    [entry] = (await call("GET", "/api/v1/admin/study")).json()
    assert (entry["music"], entry["answers"], entry["app_scores"]["openness"]) == (None, [1, 2, 3, 4, 5], 0.6)
    row = db.query(StudyResponse).one()
    assert (row.user_id, row.analysis_id, row.created_at) == (None, None, None)
    assert [a.user_id for a in db.query(Analysis)] == [ben.id]  # andere bleiben unberuehrt


def test_prompt_version_differs_per_mode_and_is_stable():
    assert prompt_version("science") == prompt_version("science") != prompt_version("lucas")
