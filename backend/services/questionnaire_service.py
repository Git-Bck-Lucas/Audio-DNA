"""Laedt den Big-Five-Fragebogen. Er liegt nicht im Repo, siehe backend/questionnaire/README.md."""
from pathlib import Path

from backend.api.v1.schemas import Questionnaire

QUESTIONNAIRE_FILE = Path(__file__).parent.parent / "questionnaire" / "bfi2s.json"


def load_questionnaire() -> Questionnaire | None:
    """None, wenn die Datei fehlt. Die App laeuft dann ganz normal, nur ohne Test."""
    if not QUESTIONNAIRE_FILE.exists():
        return None
    return Questionnaire.model_validate_json(QUESTIONNAIRE_FILE.read_text(encoding="utf-8"))
