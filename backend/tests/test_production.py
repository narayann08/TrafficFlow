"""
test_production.py: checks that scripts run by hand can't change the live database
by accident, while GitHub Actions still can.

Why it exists: the first sign of a mistake here would be overwritten real data, or a
collection that silently stopped.
"""

import sys

import mongomock
import pytest

from app.config import settings
from app.services import collector
from scripts import (
    collect_once,
    daily_forecasts,
    production,
    rescore_tiles,
    set_champion,
    train_models,
)

SCRIPTS_THAT_WRITE = [
    (collect_once, []),
    (daily_forecasts, []),
    (rescore_tiles, ["--write"]),
    (set_champion, ["2027-01-03-random_forest"]),
    (train_models, []),
    (train_models, ["--weekly"]),
]


@pytest.fixture
def live_database(
    fake_db: mongomock.Database, monkeypatch: pytest.MonkeyPatch
) -> mongomock.Database:
    """A PC whose .env points at the live database (here still a fake one)."""
    monkeypatch.setattr(settings, "mongodb_db", production.PRODUCTION_DB)
    monkeypatch.delenv("GITHUB_ACTIONS", raising=False)
    return fake_db


@pytest.mark.parametrize(("script", "arguments"), SCRIPTS_THAT_WRITE)
def test_scripts_stop_before_changing_live_data(
    live_database: mongomock.Database,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture,
    script: object,
    arguments: list[str],
) -> None:
    monkeypatch.setattr(sys, "argv", ["script", *arguments])
    assert script.main() == 1
    assert "--production" in capsys.readouterr().out
    assert live_database.list_collection_names() == []


def test_reading_live_data_needs_no_flag(
    live_database: mongomock.Database, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(sys, "argv", ["rescore_tiles"])
    assert rescore_tiles.main() == 0
    monkeypatch.setattr(sys, "argv", ["set_champion", "--list"])
    assert set_champion.main() == 0


@pytest.mark.parametrize("allowed_by", ["flag", "github"])
def test_flag_or_github_actions_may_write(
    live_database: mongomock.Database,
    monkeypatch: pytest.MonkeyPatch,
    allowed_by: str,
) -> None:
    arguments = ["--production"] if allowed_by == "flag" else []
    if allowed_by == "github":
        monkeypatch.setenv("GITHUB_ACTIONS", "true")
    monkeypatch.setattr(sys, "argv", ["collect_once", *arguments])
    monkeypatch.setattr(collector.weather, "fetch_current_weather", dict)
    tiles = {
        "junctions_ok": 1,
        "junctions_total": 1,
        "tiles_fetched": 1,
        "errors": [],
    }
    monkeypatch.setattr(collect_once, "run_tile_collection", lambda slot: tiles)
    assert collect_once.main() == 0
    assert live_database["collection_runs"].count_documents({}) == 1
