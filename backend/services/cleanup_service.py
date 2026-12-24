"""Loescht Name und Mailadresse nach den Fristen aus der Datenschutzerklaerung."""
import asyncio
import logging
from datetime import datetime, timezone

from backend.db.repository import delete_expired_access_requests
from backend.db.database import SessionLocal

logger = logging.getLogger("audio_dna.cleanup")

# Beim Deploy startet die App vor der Migration. Kurz warten, sonst fehlen evtl. Spalten.
START_DELAY_SECONDS = 5 * 60
INTERVAL_SECONDS = 24 * 60 * 60


def cleanup_once() -> None:
    """Ein Durchlauf. Wirft nie, sonst waere nach einem Fehler dauerhaft Schluss."""
    try:
        with SessionLocal() as db:
            count = delete_expired_access_requests(db, datetime.now(timezone.utc))
        logger.info("Abgelaufene Zugangsanfragen geloescht: %s", count)
    except Exception:
        logger.exception("Loeschen abgelaufener Zugangsanfragen fehlgeschlagen")


async def run_daily_cleanup() -> None:
    await asyncio.sleep(START_DELAY_SECONDS)
    while True:
        # Datenbankzugriffe blockieren, deshalb in einem eigenen Thread.
        await asyncio.to_thread(cleanup_once)
        await asyncio.sleep(INTERVAL_SECONDS)
