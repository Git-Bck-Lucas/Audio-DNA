"""Tabelle fuer Zugangsanfragen, gegen eine leere SQLite-Datenbank im Speicher."""
import pytest
from sqlalchemy import create_engine, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from backend.db.models import AccessRequest


@pytest.fixture
def db():
    engine = create_engine("sqlite://")
    # Nur diese Tabelle: chunks braucht pgvector und laesst sich in SQLite nicht anlegen.
    AccessRequest.__table__.create(engine)
    with Session(engine) as session:
        yield session


def test_new_request_is_open_and_encrypted(db):
    db.add(AccessRequest(name="Anna", email="anna@example.com"))
    db.commit()

    request = db.query(AccessRequest).one()
    assert (request.name, request.email, request.status) == ("Anna", "anna@example.com", "open")

    # Am Model vorbei gelesen, also so, wie es wirklich in der Datenbank steht.
    raw = db.execute(text("SELECT name, email FROM access_requests")).one()
    assert "Anna" not in raw.name
    assert "anna@example.com" not in raw.email


def test_unknown_status_is_rejected(db):
    db.add(AccessRequest(name="Anna", email="anna@example.com", status="aktiv"))
    with pytest.raises(IntegrityError):
        db.commit()
