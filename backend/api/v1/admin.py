"""Verwaltung der Spotify-Plaetze, nur fuer den Admin.

Eintragen und Entfernen passiert von Hand im Spotify-Dashboard, dafuer gibt es keine API.
Die Endpoints hier halten nur fest, was dort schon erledigt ist.
"""
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from backend.api.dependencies import get_admin_user
from backend.api.v1.schemas import AccessRequestOut, PersonIn
from backend.db.models import AccessRequest
from backend.db.repository import (
    activate_access_request,
    count_active_access_requests,
    create_access_request,
    get_access_request,
    has_current_access_request,
    list_access_requests,
    remove_access_request,
)
from backend.db.session import get_db

# So viele Nutzer erlaubt Spotify im Development Mode. Der Besitzer der App zaehlt nicht mit.
SPOTIFY_PLACES = 5

# Die Pruefung haengt am Router, nicht am einzelnen Endpoint. So ist auch jeder spaetere
# Endpoint in dieser Datei geschuetzt, selbst wenn niemand daran denkt.
router = APIRouter(prefix="/admin", tags=["admin"], dependencies=[Depends(get_admin_user)])


def _get_or_404(db: Session, request_id: int) -> AccessRequest:
    access_request = get_access_request(db, request_id)
    if access_request is None:
        raise HTTPException(status_code=404, detail="not_found")
    return access_request


def _require_free_place(db: Session) -> None:
    if count_active_access_requests(db) >= SPOTIFY_PLACES:
        raise HTTPException(status_code=409, detail="no_place_free")


@router.get("/access-requests", response_model=list[AccessRequestOut])
def get_access_requests(db: Session = Depends(get_db)) -> list[AccessRequest]:
    return list_access_requests(db)


@router.post("/access-requests", response_model=AccessRequestOut, status_code=201)
def add_person(data: PersonIn, db: Session = Depends(get_db)) -> AccessRequest:
    """Traegt jemanden nach, der im Dashboard schon steht, aber nie angefragt hat."""
    # Anders als beim oeffentlichen Formular darf die Antwort hier verraten, dass es die
    # Adresse schon gibt. Der Admin sieht sie ohnehin.
    if has_current_access_request(db, data.email):
        raise HTTPException(status_code=409, detail="already_known")
    _require_free_place(db)
    return activate_access_request(db, create_access_request(db, data.name, data.email))


@router.post("/access-requests/{request_id}/activate", response_model=AccessRequestOut)
def activate(request_id: int, db: Session = Depends(get_db)) -> AccessRequest:
    access_request = _get_or_404(db, request_id)
    if access_request.status != "open":
        raise HTTPException(status_code=409, detail="wrong_status")
    _require_free_place(db)
    return activate_access_request(db, access_request)


@router.post("/access-requests/{request_id}/remove", response_model=AccessRequestOut)
def remove(request_id: int, db: Session = Depends(get_db)) -> AccessRequest:
    """Beendet einen Zugang oder nimmt eine wartende Anfrage aus der Schlange."""
    access_request = _get_or_404(db, request_id)
    if access_request.status == "removed":
        raise HTTPException(status_code=409, detail="wrong_status")
    return remove_access_request(db, access_request)
