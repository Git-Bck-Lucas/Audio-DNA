from datetime import datetime, timezone

from backend.services.place_rules import replaceable_from

ACTIVATED = datetime(2026, 12, 1, tzinfo=timezone.utc)


def test_three_days_after_first_analysis():
    analysis = datetime(2026, 12, 5, tzinfo=timezone.utc)
    assert replaceable_from(ACTIVATED, analysis) == datetime(2026, 12, 8, tzinfo=timezone.utc)


def test_fourteen_days_without_analysis():
    assert replaceable_from(ACTIVATED, None) == datetime(2026, 12, 15, tzinfo=timezone.utc)
