from sqlalchemy import Boolean, CheckConstraint, Column, Integer, String, DateTime, ForeignKey, Text
from sqlalchemy.dialects.postgresql import JSONB, ARRAY
from pgvector.sqlalchemy import Vector
from datetime import datetime, timezone
from backend.db.database import Base
from backend.db.encrypted_type import EncryptedString

class User(Base):
    __tablename__ = "users"
    id = Column(Integer, primary_key=True)
    spotify_id_hash = Column(String, unique=True, nullable=False)
    access_token = Column(EncryptedString)
    refresh_token = Column(EncryptedString)
    token_expires_at = Column(DateTime(timezone=True))
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
    
class Analysis(Base):
    __tablename__ = "analysis"
    id =  Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    result = Column(JSONB, nullable=False)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
    
class Chunks(Base):
    __tablename__ = "chunks"

    id = Column(Integer, primary_key=True)
    source = Column(String(255), nullable=False)
    author = Column(String(255), nullable=False)
    chunk_index = Column(Integer, nullable=False)
    text = Column(Text, nullable=False)
    embedding = Column(Vector(384), nullable=False)
    # Metadaten fuers (aktuell abgeschaltete) gefilterte Retrieval: lexikalisch getaggte
    # MUSIC-Dimensionen und Big-Five-Traits. Werden beim Ingest befuellt, zur Suchzeit aber
    # nicht mehr gelesen — siehe search_similar_chunks und backend/rag/README.md Abschnitt 4b.
    # (befüllt beim Ingest via backend.rag.chunk_tagging). Ein Chunk kann zu mehreren gehören
    # oder zu keiner (dann leere Liste) -> Postgres-ARRAY, filterbar per "wert = ANY(spalte)".
    dimensions = Column(ARRAY(String), nullable=False, default=list)
    traits = Column(ARRAY(String), nullable=False, default=list)


class AccessRequest(Base):
    """Anfrage auf einen der 5 Plaetze im Spotify Development Mode."""
    __tablename__ = "access_requests"
    __table_args__ = (
        # Die Datenbank lehnt Tippfehler im Status ab, nicht erst die Admin-Seite.
        CheckConstraint("status IN ('open', 'active', 'removed')", name="ck_access_requests_status"),
    )

    id = Column(Integer, primary_key=True)
    # Verschluesselt wie die Tokens: Spaeter haengt die Anfrage an einem User und damit an
    # dessen Analysen. Im Klartext stuende neben jedem Persoenlichkeitsprofil ein Name.
    name = Column(EncryptedString, nullable=False)
    email = Column(EncryptedString, nullable=False)
    # open = wartet, active = im Spotify-Dashboard eingetragen, removed = beendet oder abgelehnt
    status = Column(String, nullable=False, default="open")
    created_at = Column(DateTime(timezone=True), nullable=False, default=lambda: datetime.now(timezone.utc))
    activated_at = Column(DateTime(timezone=True))
    removed_at = Column(DateTime(timezone=True))
    # Welcher Login gehoert dazu? Ordnet der Admin zu, weil Spotify uns die Mailadresse
    # eines Logins nicht verraet. Leer, solange das nicht passiert ist.
    user_id = Column(Integer, ForeignKey("users.id"))


class StudyResponse(Base):
    """Antworten auf den Big-Five-Test, nur von Leuten, die der Auswertung zugestimmt haben.

    Endet der Zugang, werden user_id, analysis_id und created_at geleert. Uebrig bleibt eine
    Zeile ohne Verbindung zur Person, siehe remove_access_request.
    """
    __tablename__ = "study_responses"

    id = Column(Integer, primary_key=True)
    # unique: Den Test macht jede Person nur einmal. Mehrere leere Werte sind erlaubt.
    user_id = Column(Integer, ForeignKey("users.id"), unique=True)
    # Solange der Zugang laeuft, fuehrt das zum Musikprofil (Genres, Artists, Kennzahlen).
    analysis_id = Column(Integer, ForeignKey("analysis.id"))
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
    instrument = Column(String, nullable=False)
    answers = Column(JSONB, nullable=False)
    # Kopie der App-Werte, weil die Analyse beim Ende des Zugangs geloescht wird
    app_scores = Column(JSONB, nullable=False)
    mode = Column(String, nullable=False)
    model = Column(String)
    # Leer bei Analysen aus der Zeit, bevor es die Prompt-Version gab
    prompt_version = Column(String)
    # Vor dem ersten Ergebnis ausgefuellt? Danach antwortet man leicht passend zum Ergebnis.
    before_result = Column(Boolean, nullable=False)
