"""Ab wann darf ein Platz an die naechste Person gehen?"""
from datetime import datetime, timedelta

# Zeit, um auch den zweiten Erklaerstil auszuprobieren
AFTER_ANALYSIS = timedelta(days=3)
# Wer sich so lange nicht einloggt, nutzt den Platz vermutlich nicht mehr
WITHOUT_ANALYSIS = timedelta(days=14)


def replaceable_from(activated_at: datetime, first_analysis_at: datetime | None) -> datetime:
    if first_analysis_at is not None:
        return first_analysis_at + AFTER_ANALYSIS
    return activated_at + WITHOUT_ANALYSIS
