import logging

from fastapi import APIRouter, BackgroundTasks, Depends
from sqlalchemy.orm import Session

from backend.api.rate_limit import rate_limit_access_request
from backend.api.v1.schemas import AccessRequestIn
from backend.db.repository import create_access_request, has_current_access_request
from backend.db.session import get_db
from backend.services.mail_service import notify_new_request

logger = logging.getLogger("audio_dna.access_requests")

router = APIRouter(prefix="/access-requests", tags=["access-requests"])


@router.post("", status_code=202, dependencies=[Depends(rate_limit_access_request)])
def request_access(
    data: AccessRequestIn, background: BackgroundTasks, db: Session = Depends(get_db)
) -> dict[str, str]:
    """Nimmt eine Anfrage auf einen Spotify-Platz an.

    Die Antwort ist immer gleich, auch bei Bots und doppelten Anfragen. Sonst koennte
    jeder durch Ausprobieren herausfinden, welche Mailadressen hier schon bekannt sind.
    """
    if data.website:
        logger.info("Anfrage verworfen: Fangfeld ausgefuellt")
    elif has_current_access_request(db, data.email):
        logger.info("Anfrage verworfen: Adresse wartet schon oder ist freigeschaltet")
    else:
        create_access_request(db, data.name, data.email)
        # Erst nach der Antwort verschicken. Sonst dauerte sie nur bei neuen Adressen
        # laenger, und die Wartezeit verriete, was die gleiche Antwort verbergen soll.
        background.add_task(notify_new_request, data.name, data.email)
        logger.info("Neue Zugangsanfrage gespeichert")
    return {"status": "received"}
