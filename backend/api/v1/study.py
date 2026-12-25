"""Freiwilliger Big-Five-Test zum Vergleich mit der Schaetzung aus den Musikdaten.

Ausgewertet wird im Browser. Hier kommt nur an, was jemand ausdruecklich freigegeben hat.
"""
from typing import get_args

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from backend.api.dependencies import get_current_user
from backend.api.v1.schemas import StudyOut, StudyResponseIn, Trait
from backend.db.models import StudyResponse, User
from backend.db.repository import (
    create_study_response,
    delete_study_response,
    get_analysis,
    get_study_response,
    has_earlier_analysis,
)
from backend.db.session import get_db
from backend.services.questionnaire_service import load_questionnaire

router = APIRouter(prefix="/study", tags=["study"])


@router.get("")
def get_study(user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> StudyOut:
    response = get_study_response(db, user.id)
    return StudyOut(
        questionnaire=load_questionnaire(),
        answers=response.answers if response else None,
    )


@router.post("/response", status_code=201)
def save_response(
    data: StudyResponseIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> None:
    questionnaire = load_questionnaire()
    analysis = get_analysis(db, data.analysis_id, user.id)
    if questionnaire is None or analysis is None:
        raise HTTPException(status_code=404, detail="not_found")
    if len(data.answers) != len(questionnaire.items):
        raise HTTPException(status_code=422, detail="wrong_number_of_answers")
    if get_study_response(db, user.id) is not None:
        raise HTTPException(status_code=409, detail="already_answered")

    personality = analysis.result["personality"]
    create_study_response(db, StudyResponse(
        user_id=user.id,
        analysis_id=analysis.id,
        instrument=questionnaire.name,
        answers=data.answers,
        app_scores={trait: personality[trait]["score"] for trait in get_args(Trait)},
        mode=personality["mode"],
        model=personality.get("api_usage", {}).get("model"),
        prompt_version=personality.get("prompt_version"),
        # Wer schon frueher ein Ergebnis gesehen hat, zaehlt nicht mehr als unbeeinflusst.
        before_result=data.before_result and not has_earlier_analysis(db, analysis),
    ))


@router.delete("/response", status_code=204)
def withdraw(user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> None:
    """Zustimmung zurueckziehen. Geht, solange der Zugang laeuft."""
    delete_study_response(db, user.id)
