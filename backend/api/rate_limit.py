import time

from fastapi import Depends, HTTPException, Request

from backend.api.dependencies import get_current_user
from backend.db.models import User

WINDOW_SECONDS = 3600
MAX_REQUESTS = 5  # Analysen pro Nutzer und Stunde
MAX_ACCESS_REQUESTS = 5  # Zugangsanfragen pro IP-Adresse und Stunde

# Schluessel -> (window_start_timestamp, count). Nur im Arbeitsspeicher, nach einem
# Neustart leer. Reicht, solange die App in einem einzigen Prozess laeuft.
_hits: dict[int, tuple[float, int]] = {}
_access_request_hits: dict[str, tuple[float, int]] = {}


def _count_hit(hits: dict, key: int | str, max_requests: int) -> None:
    """Zaehlt einen Aufruf mit und wirft 429, sobald das Limit im Zeitfenster voll ist."""
    now = time.time()

    # Abgelaufene Eintraege loeschen. Sonst wuechse das dict mit jedem Besucher weiter,
    # und IP-Adressen blieben laenger liegen als noetig.
    for old in [k for k, (start, _) in hits.items() if now - start > WINDOW_SECONDS]:
        del hits[old]

    window_start, count = hits.get(key, (now, 0))
    if count >= max_requests:
        retry_after = int(window_start + WINDOW_SECONDS - now)
        raise HTTPException(
            status_code=429,
            detail="Rate limit exceeded",
            headers={"Retry-After": str(retry_after)},
        )
    hits[key] = (window_start, count + 1)


def client_ip(request: Request) -> str:
    """Adresse des Besuchers, nicht die unseres Webservers.

    Die direkte Verbindung kommt immer von Caddy. Wen Caddy vor sich hatte, steht im
    Header X-Forwarded-For. Den kann aber auch der Besucher selbst mitschicken, deshalb
    zaehlt nur der letzte Eintrag: Den hat Caddy geschrieben.
    """
    forwarded = ",".join(request.headers.getlist("x-forwarded-for"))
    if forwarded:
        return forwarded.split(",")[-1].strip()
    # Ohne Webserver davor, also lokal und in den Tests.
    return request.client.host if request.client else "unknown"


async def rate_limit_analysis(user: User = Depends(get_current_user)) -> User:
    _count_hit(_hits, user.id, MAX_REQUESTS)
    return user


async def rate_limit_access_request(request: Request) -> None:
    _count_hit(_access_request_hits, client_ip(request), MAX_ACCESS_REQUESTS)
