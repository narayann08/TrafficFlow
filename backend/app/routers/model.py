"""
model.py: GET /api/model (the champion's model card) and GET /api/model/accuracy
(the daily scores of saved forecasts), for the "How it works" page.

Who calls this:  the website (/model).
Why it exists:   shows honestly how the models compare with the simple baseline,
                 using the numbers saved when the champion was trained.
"""

from fastapi import APIRouter, Query

from app.config import settings
from app.levels import LEVEL_THRESHOLDS
from app.ml import model_store
from app.ml.models import MODEL_LABELS
from app.schemas import AccuracyResponse, ModelResponse
from app.services import accuracy, predictor, traffic_data

router = APIRouter(prefix="/api/model")


@router.get("/accuracy", response_model=AccuracyResponse)
def model_accuracy(days: int = Query(30, ge=1, le=90)) -> dict:
    """Daily "were we right?" scores, oldest first, with the baseline next to them."""
    return accuracy.get_recent_scores(days)


@router.get("", response_model=ModelResponse)
def model_card() -> dict:
    """The champion's card, or "collecting_data" (with progress) before the first training."""
    predictor.ensure_current()
    card = model_store.champion_card()
    answer = {
        "status": "collecting_data" if card is None else "ready",
        "method": predictor.status()["method"],
        "days_collected": traffic_data.count_days_collected(),
        "min_training_days": settings.min_training_days,
        "champion": None,
        "comparison": [],
        "feature_importance": [],
        "confusion_matrix": [],
        "level_thresholds": {
            **{level: minimum for minimum, level in LEVEL_THRESHOLDS},
            "heavy": 0.0,
        },
    }
    if card is None:
        return answer
    answer.update(
        champion={
            "version": card["version"],
            "name": card["model_name"],
            "label": MODEL_LABELS.get(card["model_name"], card["model_name"]),
            "created_at": card["created_at"],
            "training_data": card["training_data"],
            "notes": card.get("notes", ""),
        },
        comparison=[
            {**score, "label": MODEL_LABELS.get(score["name"], score["name"])}
            for score in card["comparison"]
        ],
        feature_importance=card["feature_importance"],
        confusion_matrix=card["confusion_matrix"],
    )
    return answer
