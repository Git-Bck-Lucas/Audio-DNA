"""Loeschfristen aus der Datenschutzerklaerung: 30 Tage und 6 Monate."""
from datetime import datetime, timedelta, timezone
from unittest.mock import patch

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from backend.db.models import AccessRequest
from backend.db.repository import delete_expired_access_requests
from backend.services.cleanup_service import cleanup_once

NOW = datetime(2026, 12, 24, tzinfo=timezone.utc)


def ago(days: int | None) -> datetime | None:
    return None if days is None else NOW - timedelta(days=days)


@pytest.mark.parametrize("status, created, activated, removed, expected", [
    ("removed", 60, 50, 29, "geloescht"),
    ("removed", 60, 50, 20, "bleibt"),
    ("removed", 400, 390, 20, "bleibt"),        # lange dabei, aber erst kuerzlich beendet
    ("open", 179, None, None, "geloescht"),
    ("open", 100, None, None, "bleibt"),
    ("removed", 179, None, 5, "geloescht"),     # spaet abgelehnt: 6 Monate gehen vor
    ("active", 400, 390, None, "bleibt"),
])
def test_retention(status, created, activated, removed, expected):
    engine = create_engine("sqlite://")
    AccessRequest.__table__.create(engine)
    with Session(engine) as db:
        db.add(AccessRequest(
            name="Anna", email="anna@example.com", status=status,
            created_at=ago(created), activated_at=ago(activated), removed_at=ago(removed),
        ))
        db.commit()

        deleted = delete_expired_access_requests(db, NOW)

        assert (deleted, db.query(AccessRequest).count()) == ((1, 0) if expected == "geloescht" else (0, 1))


@patch("backend.services.cleanup_service.SessionLocal", side_effect=Exception("Datenbank weg"))
def test_failed_run_does_not_stop_the_job(_):
    cleanup_once()
