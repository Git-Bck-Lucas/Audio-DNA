"""Verwaltung der Spotify-Plaetze, nur fuer den Admin."""
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from backend.api.dependencies import get_admin_user
from backend.api.v1.schemas import AccessRequestOut
from backend.db.models import AccessRequest
from backend.db.repository import list_access_requests
from backend.db.session import get_db

# Die Pruefung haengt am Router, nicht am einzelnen Endpoint. So ist auch jeder spaetere
# Endpoint in dieser Datei geschuetzt, selbst wenn niemand daran denkt.
router = APIRouter(prefix="/admin", tags=["admin"], dependencies=[Depends(get_admin_user)])


@router.get("/access-requests", response_model=list[AccessRequestOut])
def get_access_requests(db: Session = Depends(get_db)) -> list[AccessRequest]:
    return list_access_requests(db)
