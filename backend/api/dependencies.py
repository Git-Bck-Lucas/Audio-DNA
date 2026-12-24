import secrets

from fastapi import Request, Depends, HTTPException
from sqlalchemy.orm import Session
from backend.config import settings
from backend.db.session import get_db
from backend.db.repository import get_user_by_id
from backend.db.models import User
from backend.services.pseudonymization import hash_spotify_id

def get_current_user(request: Request, db: Session = Depends(get_db)) -> User:
    user_id = request.session.get("user_id")
    if user_id is None:
        raise HTTPException(status_code=401, detail="Not authenticated")

    user = get_user_by_id(db, user_id)
    if user is None:
        raise HTTPException(status_code=401, detail="Not authenticated")

    return user


def is_admin(user: User) -> bool:
    """Gehoert dieser User zum Account aus ADMIN_SPOTIFY_ID?

    In der Datenbank steht nur der Hash der Spotify-ID, also vergleichen wir Hashes.
    """
    # Ohne diese Zeile waere der Vergleichswert bei fehlender Einstellung der Hash eines
    # leeren Textes. Zugang gibt es nur, wenn ausdruecklich ein Admin eingetragen ist.
    if not settings.ADMIN_SPOTIFY_ID:
        return False
    return secrets.compare_digest(user.spotify_id_hash, hash_spotify_id(settings.ADMIN_SPOTIFY_ID))


def get_admin_user(user: User = Depends(get_current_user)) -> User:
    """Laesst nur den Admin durch. Ohne Login scheitert schon get_current_user mit 401."""
    if not is_admin(user):
        raise HTTPException(status_code=403, detail="Not allowed")
    return user
