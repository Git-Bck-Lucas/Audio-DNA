from pydantic import BaseModel, Field
from datetime import datetime
from typing import Annotated, Literal

Mode = Literal["science", "lucas"]

class UserResponse(BaseModel):
    created_at: datetime
    # Wird NICHT in der DB gehalten (siehe services/pseudonymization.py), sondern pro
    # Aufruf frisch bei Spotify geholt. None, wenn Spotify gerade nicht erreichbar ist.
    display_name: str | None = None
    # Nur damit das Frontend den Link zur Verwaltung zeigt. Geschuetzt ist sie durch
    # get_admin_user, nicht durch dieses Feld.
    is_admin: bool = False

    model_config = {"from_attributes": True}
    
class AnalysisResponse(BaseModel):
    id: int
    user_id: int
    result: dict
    created_at: datetime
    
    model_config = {"from_attributes": True}
    
class TraitScore(BaseModel):
    score: float                                    # 0.0–1.0
    confidence: Literal["high", "medium", "low"]
    reasoning: str
    
class PersonalityScores(BaseModel):
    openness: TraitScore
    conscientiousness: TraitScore
    extraversion: TraitScore
    agreeableness: TraitScore
    neuroticism: TraitScore
    # Bewusst als letztes Feld: Structured Output wird in Feldreihenfolge erzeugt, das
    # Modell schreibt die Zusammenfassung also NACH den fünf Einzelbegründungen.
    summary: str


Trait = Literal["openness", "conscientiousness", "extraversion", "agreeableness", "neuroticism"]


class QuestionnaireItem(BaseModel):
    text: str
    trait: Trait
    # Umgepolt: Zustimmung spricht fuer einen niedrigen Wert
    reversed: bool


class Questionnaire(BaseModel):
    """Aufbau der Datei in backend/questionnaire/."""
    name: str
    intro: str
    scale: list[str] = Field(min_length=5, max_length=5)
    source: str
    items: list[QuestionnaireItem] = Field(min_length=1)


Answer = Annotated[int, Field(ge=1, le=5)]


class StudyOut(BaseModel):
    # None: Auf diesem Server liegt kein Fragebogen, das Frontend bietet den Test nicht an.
    questionnaire: Questionnaire | None
    # Nur bei Leuten, die der Speicherung zugestimmt haben
    answers: list[Answer] | None


class StudyResponseIn(BaseModel):
    analysis_id: int
    answers: list[Answer]
    before_result: bool
    # Ohne Zustimmung nimmt der Server nichts an, auch wenn das Frontend einen Fehler hat.
    consent: Literal[True]


class StudyEntryOut(BaseModel):
    """Eine Teilnahme, wie die Verwaltung sie sieht. Ohne Name, nur fuer den Admin."""
    id: int
    instrument: str
    answers: list[Answer]
    app_scores: dict[Trait, float]
    mode: Mode
    model: str | None
    prompt_version: str | None
    before_result: bool
    # Genres, Artists und Kennzahlen. None, sobald der Zugang beendet ist.
    music: dict | None


class PersonIn(BaseModel):
    # Keine Zeilenumbrueche: Der Name landet spaeter in einer Mail.
    name: str = Field(min_length=1, max_length=100, pattern=r"^[^\r\n]+$")
    # Nur die grobe Form. Ob die Adresse zu einem Spotify-Account gehoert, zeigt sich
    # erst beim Eintragen im Dashboard. Ohne Komma und Co., weil wir an die Adresse Mails
    # schicken und daraus nie mehrere Empfaenger werden duerfen.
    email: str = Field(max_length=254, pattern=r"^[^@\s,;<>]+@[^@\s,;<>]+\.[^@\s,;<>]+$")

    model_config = {"str_strip_whitespace": True}


class AccessRequestIn(PersonIn):
    # Fangfeld: im Formular unsichtbar. Menschen lassen es leer, Bots fuellen es aus.
    website: str = ""


class AccessRequestOut(BaseModel):
    """Eine Anfrage, wie die Verwaltung sie sieht. Nur fuer den Admin."""
    id: int
    name: str
    email: str
    status: Literal["open", "active", "removed"]
    created_at: datetime
    activated_at: datetime | None
    removed_at: datetime | None
    # Ist der passende Login zugeordnet? Ohne ihn wissen wir nichts ueber Analysen.
    linked: bool
    # Erste Analyse seit der Freischaltung
    first_analysis_at: datetime | None
    # Nur bei active: ab dann darf der Platz an jemand anderen gehen
    replaceable_from: datetime | None
    # Nur direkt nach Freischalten oder Beenden: Ging die Mail an die Person raus?
    mail_sent: bool | None = None


class LoginOut(BaseModel):
    """Ein Login, der noch zu keinem Platz gehoert."""
    user_id: int
    display_name: str | None
    first_login_at: datetime


class LinkIn(BaseModel):
    # None loest eine falsche Zuordnung wieder
    user_id: int | None
