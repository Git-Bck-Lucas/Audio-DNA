"""Verwaltung der Spotify-Plaetze, nur fuer den Admin.

Eintragen und Entfernen passiert von Hand im Spotify-Dashboard, dafuer gibt es keine API.
Die Endpoints hier halten nur fest, was dort schon erledigt ist.
"""
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from backend.api.dependencies import get_admin_user, is_admin
from backend.api.v1.schemas import AccessRequestOut, LinkIn, LoginOut, PersonIn, StudyEntryOut
from backend.db.models import AccessRequest
from backend.db.repository import (
    activate_access_request,
    count_active_access_requests,
    create_access_request,
    delete_access_request,
    get_access_request,
    get_first_analysis_date,
    has_current_access_request,
    link_access_request,
    list_access_requests,
    list_study_responses,
    list_unlinked_users,
    remove_access_request,
)
from backend.db.session import get_db
from backend.services.mail_service import send_access_ended, send_access_granted
from backend.services.place_rules import replaceable_from
from backend.services.spotify_auth_service import load_display_name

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


def _to_out(db: Session, access_request: AccessRequest) -> AccessRequestOut:
    """Ergaenzt, was nicht in der Tabelle steht, sondern sich aus den Analysen ergibt."""
    first_analysis_at = None
    free_from = None
    if access_request.status == "active":
        if access_request.user_id is not None:
            first_analysis_at = get_first_analysis_date(
                db, access_request.user_id, since=access_request.activated_at
            )
        free_from = replaceable_from(access_request.activated_at, first_analysis_at)
    return AccessRequestOut(
        id=access_request.id,
        name=access_request.name,
        email=access_request.email,
        status=access_request.status,
        created_at=access_request.created_at,
        activated_at=access_request.activated_at,
        removed_at=access_request.removed_at,
        linked=access_request.user_id is not None,
        first_analysis_at=first_analysis_at,
        replaceable_from=free_from,
    )


@router.get("/access-requests")
def get_access_requests(db: Session = Depends(get_db)) -> list[AccessRequestOut]:
    return [_to_out(db, access_request) for access_request in list_access_requests(db)]


@router.get("/logins")
def get_unlinked_logins(db: Session = Depends(get_db)) -> list[LoginOut]:
    """Wer hat sich eingeloggt, ohne dass wir wissen, zu welcher Anfrage das gehoert?"""
    return [
        LoginOut(user_id=user.id, display_name=load_display_name(db, user), first_login_at=user.created_at)
        for user in list_unlinked_users(db)
        if not is_admin(user)
    ]


@router.post("/access-requests", status_code=201)
def add_person(data: PersonIn, db: Session = Depends(get_db)) -> AccessRequestOut:
    """Traegt jemanden nach, der im Dashboard schon steht, aber nie angefragt hat.

    Ohne Mail, denn die Person hat ihren Zugang ja schon.
    """
    # Anders als beim oeffentlichen Formular darf die Antwort hier verraten, dass es die
    # Adresse schon gibt. Der Admin sieht sie ohnehin.
    if has_current_access_request(db, data.email):
        raise HTTPException(status_code=409, detail="already_known")
    _require_free_place(db)
    access_request = create_access_request(db, data.name, data.email)
    return _to_out(db, activate_access_request(db, access_request))


@router.post("/access-requests/{request_id}/activate")
def activate(request_id: int, db: Session = Depends(get_db)) -> AccessRequestOut:
    access_request = _get_or_404(db, request_id)
    if access_request.status != "open":
        raise HTTPException(status_code=409, detail="wrong_status")
    _require_free_place(db)
    out = _to_out(db, activate_access_request(db, access_request))
    # Erst speichern, dann schreiben. Und hier anders als beim Formular vor der Antwort,
    # damit der Admin sofort sieht, wenn die Mail nicht rausging.
    out.mail_sent = send_access_granted(out.name, out.email)
    return out


@router.post("/access-requests/{request_id}/remove")
def remove(request_id: int, db: Session = Depends(get_db)) -> AccessRequestOut:
    """Beendet einen Zugang oder nimmt eine wartende Anfrage aus der Schlange."""
    access_request = _get_or_404(db, request_id)
    if access_request.status == "removed":
        raise HTTPException(status_code=409, detail="wrong_status")
    had_access = access_request.status == "active"
    out = _to_out(db, remove_access_request(db, access_request))
    # Abgelehnte Anfragen bekommen keine Mail, oft ist es Spam mit fremder Adresse.
    if had_access:
        out.mail_sent = send_access_ended(out.name, out.email)
    return out


@router.post("/access-requests/{request_id}/link")
def link(request_id: int, data: LinkIn, db: Session = Depends(get_db)) -> AccessRequestOut:
    """Haelt fest, welcher Login zu dieser Person gehoert, oder loest die Zuordnung."""
    access_request = _get_or_404(db, request_id)
    if access_request.status != "active":
        raise HTTPException(status_code=409, detail="wrong_status")
    # Nur Logins aus der Liste oben. Sonst liesse sich ein Login doppelt vergeben, und beim
    # Entfernen der einen Person wuerden die Tokens der anderen geloescht.
    if data.user_id is not None and data.user_id not in [
        user.id for user in list_unlinked_users(db) if not is_admin(user)
    ]:
        raise HTTPException(status_code=409, detail="login_not_available")
    return _to_out(db, link_access_request(db, access_request, data.user_id))


@router.delete("/access-requests/{request_id}", status_code=204)
def delete(request_id: int, db: Session = Depends(get_db)) -> None:
    """Loescht Name und Mailadresse sofort, wenn jemand darum bittet."""
    access_request = _get_or_404(db, request_id)
    # Erst entfernen, dann loeschen. Sonst verschwaende ein belegter Platz aus der Liste,
    # obwohl die Person im Spotify-Dashboard noch eingetragen ist.
    if access_request.status != "removed":
        raise HTTPException(status_code=409, detail="wrong_status")
    delete_access_request(db, access_request)


@router.get("/study")
def get_study(db: Session = Depends(get_db)) -> list[StudyEntryOut]:
    """Testantworten neben App-Werten und Musikprofil, um daraus fuer den Prompt zu lernen."""
    return [
        StudyEntryOut(
            id=response.id,
            instrument=response.instrument,
            answers=response.answers,
            app_scores=response.app_scores,
            mode=response.mode,
            model=response.model,
            prompt_version=response.prompt_version,
            before_result=response.before_result,
            music=None if analysis is None else {
                key: value for key, value in analysis.result.items() if key not in ("personality", "sources")
            },
        )
        for response, analysis in list_study_responses(db)
    ]
