"""
test_weekly_retrain.py: checks when the weekly retrain trains, and when it promotes.

Why it exists: a new model may only replace the champion if it is at least as good
on days neither has seen; a worse model must be saved but not used, and nothing may
be trained before there are 14 days or 3 new days. Training itself is faked here
(test_ml.py covers it), so these tests only check the decisions.
"""

from datetime import UTC, date, datetime, timedelta

import pandas as pd
import pytest

from scripts import train_models
from tests.ml_data import make_rows

FIRST_DAY = date(2027, 1, 1)


def card(
    trained_to: date, age_days: float, model_name: str = "random_forest"
) -> dict:
    return {
        "version": f"2027-01-15-{model_name}",
        "model_name": model_name,
        "created_at": datetime.now(UTC) - timedelta(days=age_days),
        "training_data": {"to": trained_to.isoformat()},
    }


@pytest.fixture
def fake_training(monkeypatch: pytest.MonkeyPatch) -> dict:
    """Fake training: the new model scores 0.07; records what gets saved."""
    saved: dict = {}
    monkeypatch.setattr(
        train_models,
        "train_and_compare",
        lambda data, quick, test_from=None: {
            "results": {
                "baseline": {"mae_ratio": 0.09},
                "gradient_boosting": {"mae_ratio": 0.07},
            },
            "test_days": 4,
        },
    )
    monkeypatch.setattr(train_models, "describe_data", lambda data, run: None)
    monkeypatch.setattr(
        train_models,
        "pick_and_refit",
        lambda run, data: ("gradient_boosting", object()),
    )

    def save(data, run, picked, save, notes, make_champion=True):
        saved.update(notes=notes, make_champion=make_champion)
        return "new-version"

    monkeypatch.setattr(train_models, "train_and_save", save)
    monkeypatch.setattr(train_models.model_store, "cleanup_old_models", lambda: 0)
    return saved


def use(
    monkeypatch: pytest.MonkeyPatch,
    data: pd.DataFrame,
    champion: dict | None,
    current_mae: float = 0.08,
    newest: dict | None = None,
) -> None:
    """The data, the champion (None = nothing trained) and the newest model's card."""
    monkeypatch.setattr(train_models, "load_complete_days", lambda last_day=None: data)
    monkeypatch.setattr(
        train_models.model_store, "list_models", lambda: [newest or champion]
    )
    monkeypatch.setattr(
        train_models.model_store, "load_champion", lambda: (object(), champion)
    )
    monkeypatch.setattr(
        train_models,
        "score_on_windows",
        lambda model, run: {"mae_ratio": current_mae},
    )


def test_waits_for_fourteen_days(
    monkeypatch: pytest.MonkeyPatch, fake_training: dict
) -> None:
    use(monkeypatch, make_rows(FIRST_DAY, 13), champion=None)
    assert train_models.weekly_retrain() == "waiting"
    assert fake_training == {}


def test_first_training_makes_a_champion(
    monkeypatch: pytest.MonkeyPatch, fake_training: dict
) -> None:
    use(monkeypatch, make_rows(FIRST_DAY, 14), champion=None)
    assert train_models.weekly_retrain() == "first"
    assert fake_training["make_champion"] is True


def test_not_due_within_a_week(
    monkeypatch: pytest.MonkeyPatch, fake_training: dict
) -> None:
    use(monkeypatch, make_rows(FIRST_DAY, 20), card(date(2027, 1, 14), age_days=3))
    assert train_models.weekly_retrain() == "not due"
    assert fake_training == {}


def test_keeps_the_champion_with_under_three_new_days(
    monkeypatch: pytest.MonkeyPatch, fake_training: dict
) -> None:
    # trained up to 14 Jan; data until 16 Jan = 2 new days
    use(monkeypatch, make_rows(FIRST_DAY, 16), card(date(2027, 1, 14), age_days=7))
    assert train_models.weekly_retrain() == "kept"
    assert fake_training == {}


def test_promotes_a_better_model(
    monkeypatch: pytest.MonkeyPatch, fake_training: dict
) -> None:
    use(
        monkeypatch,
        make_rows(FIRST_DAY, 21),
        card(date(2027, 1, 14), 7),
        current_mae=0.08,
    )
    assert train_models.weekly_retrain() == "promoted"
    assert fake_training["make_champion"] is True
    assert "promoted (0.070 vs current 0.080" in fake_training["notes"]


def test_saves_but_does_not_promote_a_worse_model(
    monkeypatch: pytest.MonkeyPatch, fake_training: dict
) -> None:
    use(
        monkeypatch,
        make_rows(FIRST_DAY, 21),
        card(date(2027, 1, 14), 7),
        current_mae=0.06,
    )
    assert train_models.weekly_retrain() == "kept"
    assert fake_training["make_champion"] is False
    assert "not promoted" in fake_training["notes"]


def test_a_tie_goes_to_the_newer_model(
    monkeypatch: pytest.MonkeyPatch, fake_training: dict
) -> None:
    use(
        monkeypatch,
        make_rows(FIRST_DAY, 21),
        card(date(2027, 1, 14), 7),
        current_mae=0.07,
    )
    assert train_models.weekly_retrain() == "promoted"


def test_a_baseline_champion_is_judged_as_the_website_runs_it(
    monkeypatch: pytest.MonkeyPatch, fake_training: dict
) -> None:
    # its saved file would score 0.05, but the website refits it daily: 0.09 in this run
    use(
        monkeypatch,
        make_rows(FIRST_DAY, 21),
        card(date(2027, 1, 14), 7, model_name="baseline"),
        current_mae=0.05,
    )
    assert train_models.weekly_retrain() == "promoted"
    assert "0.070 vs current 0.090" in fake_training["notes"]


def test_a_model_that_lost_last_week_still_waits_a_week(
    monkeypatch: pytest.MonkeyPatch, fake_training: dict
) -> None:
    # the champion is 10 days old, but a model that was not promoted is 2 days old
    use(
        monkeypatch,
        make_rows(FIRST_DAY, 21),
        card(date(2027, 1, 7), age_days=10),
        newest=card(date(2027, 1, 15), age_days=2),
    )
    assert train_models.weekly_retrain() == "not due"
    assert fake_training == {}


def test_last_day_stops_training_at_that_day(monkeypatch: pytest.MonkeyPatch) -> None:
    asked: dict = {}

    def load(first_day=None, last_day=None):
        asked["last_day"] = last_day
        return make_rows(FIRST_DAY, 3)

    monkeypatch.setattr(train_models, "load_training_data", load)
    monkeypatch.setattr(train_models, "today_local", lambda: date(2026, 12, 23))
    train_models.load_complete_days(date(2026, 12, 22))
    assert asked["last_day"] == date(2026, 12, 22)
    train_models.load_complete_days()
    assert asked["last_day"] == date(2026, 12, 22)  # default: yesterday (IST)
    train_models.load_complete_days(date(2026, 12, 20))
    assert asked["last_day"] == date(2026, 12, 20)
    with pytest.raises(ValueError, match="not over yet"):
        train_models.check_last_day(date(2026, 12, 23))  # today is never complete


def test_main_refuses_a_last_day_that_is_not_over(
    monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture
) -> None:
    monkeypatch.setattr(train_models, "today_local", lambda: date(2026, 12, 23))
    monkeypatch.setattr(
        "sys.argv", ["train_models", "--dry-run", "--last-day", "2026-12-23"]
    )
    assert train_models.main() == 1
    assert "not over yet" in capsys.readouterr().out
