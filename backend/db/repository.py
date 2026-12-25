# Kapselung aller DB Operationen an einem Ort. Mit Python. Um nicht in SQL in den Endpoint schreiben zu müssen
from datetime import datetime, timedelta, timezone
from sqlalchemy import and_, func, or_
from sqlalchemy.orm import Session # Übersetzt Python Ausdrücke in SQL
from backend.db.models import AccessRequest, User, Analysis, Chunks, StudyResponse

def get_user_by_spotify_id(db: Session, spotify_id_hash: str) -> User | None:
    return db.query(User).filter(User.spotify_id_hash == spotify_id_hash).first()

def get_user_by_id(db: Session, user_id: int) -> User | None:
    return db.query(User).filter(User.id == user_id).first()

def create_user(db: Session, spotify_id_hash: str, access_token: str, refresh_token: str, token_expires_at) -> User:
    user = User(spotify_id_hash = spotify_id_hash, access_token = access_token, refresh_token = refresh_token, token_expires_at = token_expires_at)
    db.add(user)
    db.commit()
    db.refresh(user) # Holt Datenbankwerte die PostgreSQL generiert hat zurück
    return user

def create_analysis(db: Session, user_id: int, result: dict) -> Analysis:
    analysis = Analysis(user_id = user_id, result = result)
    db.add(analysis)
    db.commit()
    db.refresh(analysis)
    return analysis

def get_analysis(db: Session, analysis_id: int, user_id: int) -> Analysis | None:
    """Nur eigene Analysen, sonst koennte man fremde IDs durchprobieren."""
    return db.query(Analysis).filter(Analysis.id == analysis_id, Analysis.user_id == user_id).first()

def has_earlier_analysis(db: Session, analysis: Analysis) -> bool:
    earlier = db.query(Analysis.id).filter(Analysis.user_id == analysis.user_id, Analysis.id < analysis.id)
    return earlier.first() is not None

def get_study_response(db: Session, user_id: int) -> StudyResponse | None:
    return db.query(StudyResponse).filter(StudyResponse.user_id == user_id).first()

def create_study_response(db: Session, response: StudyResponse) -> StudyResponse:
    db.add(response)
    db.commit()
    db.refresh(response)
    return response

def delete_study_response(db: Session, user_id: int) -> None:
    db.query(StudyResponse).filter(StudyResponse.user_id == user_id).delete()
    db.commit()

def list_study_responses(db: Session) -> list[tuple[StudyResponse, Analysis | None]]:
    """Alle Teilnahmen, dazu die Analyse mit dem Musikprofil, solange es sie noch gibt."""
    return (
        db.query(StudyResponse, Analysis)
        .outerjoin(Analysis, StudyResponse.analysis_id == Analysis.id)
        .order_by(StudyResponse.id)
        .all()
    )

def update_user_tokens(db: Session, user: User, access_token: str, refresh_token: str, token_expires_at) -> User:
    user.access_token = access_token
    user.refresh_token = refresh_token
    user.token_expires_at = token_expires_at
    db.commit()
    db.refresh(user)
    return user

def has_current_access_request(db: Session, email: str) -> bool:
    """Wartet diese Adresse schon oder ist sie freigeschaltet?

    Die Mails sind verschluesselt, und derselbe Text ergibt jedes Mal ein anderes Chiffrat.
    Ein WHERE email = ... faende deshalb nie etwas. Also laden, entschluesseln und in
    Python vergleichen, bei einer Handvoll Anfragen ist das schnell genug.
    """
    current = db.query(AccessRequest).filter(AccessRequest.status.in_(["open", "active"]))
    return any(request.email.casefold() == email.casefold() for request in current)

def create_access_request(db: Session, name: str, email: str) -> AccessRequest:
    access_request = AccessRequest(name=name, email=email)
    db.add(access_request)
    db.commit()
    db.refresh(access_request)
    return access_request

def list_access_requests(db: Session) -> list[AccessRequest]:
    """Alle Anfragen, die aelteste zuerst. So steht vorne, wer am laengsten wartet."""
    return db.query(AccessRequest).order_by(AccessRequest.created_at, AccessRequest.id).all()

def get_access_request(db: Session, request_id: int) -> AccessRequest | None:
    return db.get(AccessRequest, request_id)

def count_active_access_requests(db: Session) -> int:
    return db.query(AccessRequest).filter(AccessRequest.status == "active").count()

def activate_access_request(db: Session, access_request: AccessRequest) -> AccessRequest:
    access_request.status = "active"
    access_request.activated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(access_request)
    return access_request

def link_access_request(db: Session, access_request: AccessRequest, user_id: int | None) -> AccessRequest:
    access_request.user_id = user_id
    db.commit()
    db.refresh(access_request)
    return access_request

def delete_access_request(db: Session, access_request: AccessRequest) -> None:
    db.delete(access_request)
    db.commit()

# Die Datenschutzerklaerung verspricht 30 Tage und 6 Monate. Der Job laeuft nur einmal am
# Tag und kann auch mal ausfallen, deshalb etwas frueher.
KEEP_AFTER_REMOVAL = timedelta(days=28)
KEEP_WITHOUT_ACCESS = timedelta(days=175)

def delete_expired_access_requests(db: Session, now: datetime) -> int:
    """Loescht ganze Zeilen, damit auch die Verbindung zu User und Analysen weg ist.

    Belegte Plaetze sind nie betroffen, egal wie alt sie sind.
    """
    count = (
        db.query(AccessRequest)
        .filter(or_(
            and_(AccessRequest.status == "removed", AccessRequest.removed_at <= now - KEEP_AFTER_REMOVAL),
            # Nie freigeschaltet: wartet noch oder wurde abgelehnt
            and_(
                AccessRequest.status != "active",
                AccessRequest.activated_at.is_(None),
                AccessRequest.created_at <= now - KEEP_WITHOUT_ACCESS,
            ),
        ))
        .delete(synchronize_session=False)
    )
    db.commit()
    return count

def list_unlinked_users(db: Session) -> list[User]:
    """Logins mit Spotify-Zugriff, die zu keinem belegten Platz gehoeren, neueste zuerst.

    Beendete Zugaenge fallen von selbst heraus, weil ihre Tokens geloescht sind. Kommt
    jemand spaeter wieder, legt der neue Login Tokens an und die Person taucht hier auf.
    """
    linked = db.query(AccessRequest.user_id).filter(
        AccessRequest.status == "active", AccessRequest.user_id.is_not(None)
    )
    return (
        db.query(User)
        .filter(User.access_token.is_not(None), User.id.not_in(linked))
        .order_by(User.created_at.desc())
        .all()
    )

def get_first_analysis_date(db: Session, user_id: int, since: datetime) -> datetime | None:
    return (
        db.query(func.min(Analysis.created_at))
        .filter(Analysis.user_id == user_id, Analysis.created_at >= since)
        .scalar()
    )

def remove_access_request(db: Session, access_request: AccessRequest) -> AccessRequest:
    """Beendet den Zugang und loescht Tokens und Analysen des zugeordneten Logins.

    Eine Teilnahme an der Studie bleibt, aber ohne Verbindung zur Person.
    """
    if access_request.user_id is not None:
        user = db.get(User, access_request.user_id)
        user.access_token = None
        user.refresh_token = None
        user.token_expires_at = None
        # Zuerst loesen, sonst verweist die Zeile auf eine geloeschte Analyse.
        db.query(StudyResponse).filter(StudyResponse.user_id == user.id).update(
            {"user_id": None, "analysis_id": None, "created_at": None}
        )
        db.query(Analysis).filter(Analysis.user_id == user.id).delete()
    access_request.status = "removed"
    access_request.removed_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(access_request)
    return access_request

def replace_chunks(db: Session, chunks: list[Chunks]) -> None:
    """Leert die chunks-Tabelle und schreibt die neuen — atomar, ein Commit."""
    db.query(Chunks).delete()
    db.add_all(chunks)
    db.commit()
    
def search_similar_chunks(
    db: Session,
    query_vector: list[float],
    top_k: int = 5,
    dimension: str | None = None,
    trait: str | None = None,
) -> list[tuple[Chunks, float]]:
    """Findet die top_k ähnlichsten Chunks und gibt je (Chunk, Similarity) zurück.

    pgvector liefert eine Cosinus-DISTANZ (0 = identisch, 2 = gegensätzlich). Wir geben
    stattdessen die intuitivere Similarity = 1 - Distanz zurück (1.0 = perfekt, 0.0 = orthogonal),
    damit sich Treffer verschiedener Query-Strategien direkt vergleichen lassen.

    Metadatengefiltertes Retrieval (filtered vector search): Mit `dimension` und/oder `trait` wird
    die Vektorsuche VORHER auf Chunks eingeschränkt, die im Metadaten-Tag die jeweilige Dimension/den
    Trait tragen ("wert = ANY(spalte)"). Das ist BEWUSST NICHT "Hybrid Retrieval" — der Begriff meint
    die Fusion zweier Retrieval-Verfahren (dense + sparse/BM25 mit Rank-Fusion), hier gibt es nur
    eines, das auf einer Teilmenge läuft.

    ACHTUNG: Der Produktionspfad ruft OHNE Filter auf (retrieval_service.retrieve_grounding_context
    reicht `use_filter` nicht durch). Gemessen in eval_retrieval.py: gefiltert faellt recall@5 von
    1.00 auf 0.80, weil valide, aber ungetaggte Chunks ausgeschlossen werden. Der Filter lebt hier
    nur noch als Messvariante.
    """
    distance = Chunks.embedding.cosine_distance(query_vector)
    query = db.query(Chunks, distance.label("distance"))
    if dimension is not None:
        query = query.filter(Chunks.dimensions.any(dimension))
    if trait is not None:
        query = query.filter(Chunks.traits.any(trait))
    rows = query.order_by(distance).limit(top_k).all()
    return [(chunk, 1.0 - distance_value) for chunk, distance_value in rows]

if __name__ == "__main__":
    # Kurzer Smoke-Test der Score-Rückgabe. Für den vollen Strategie-Vergleich:
    #   python -m backend.rag.compare_query_strategies
    from backend.db.database import SessionLocal
    from backend.rag.dimension_queries import centroid_query

    with SessionLocal() as db:
        for dim in ("Sophisticated", "Contemporary"):
            print(f"\n=== {dim} (stem-centroid) ===")
            for chunk, score in search_similar_chunks(db, centroid_query(dim), top_k=7):
                print(f"  sim={score:.3f}  [{chunk.source}] {chunk.text[:80]}...")