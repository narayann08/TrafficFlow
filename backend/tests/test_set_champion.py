"""
test_set_champion.py: checks the rollback switch (scripts/set_champion.py).

Why it exists: putting an older model back must leave exactly one champion, and a
model whose file was cleaned up must be refused, not half-switched.
"""

from datetime import UTC, datetime, timedelta

import mongomock
import pytest

from app.ml import model_store
from scripts import set_champion


@pytest.fixture
def two_models(fake_db: mongomock.Database) -> mongomock.Database:
    now = datetime.now(UTC)
    for days_ago, version, champion, file_id in (
        (14, "2027-01-03-random_forest", False, "file-1"),
        (7, "2027-01-10-gradient_boosting", True, "file-2"),
        (21, "2026-12-28-knn", False, None),
    ):
        fake_db[model_store.REGISTRY].insert_one(
            {
                "version": version,
                "model_name": version[11:],
                "created_at": now - timedelta(days=days_ago),
                "is_champion": champion,
                "gridfs_id": file_id,
                "comparison": [{"name": version[11:], "mae_ratio": 0.05}],
            }
        )
    return fake_db


def champions(database: mongomock.Database) -> list[str]:
    return [
        c["version"] for c in database[model_store.REGISTRY].find({"is_champion": True})
    ]


def test_rollback_leaves_one_champion(
    two_models: mongomock.Database, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr("sys.argv", ["set_champion", "2027-01-03-random_forest"])
    assert set_champion.main() == 0
    assert champions(two_models) == ["2027-01-03-random_forest"]


@pytest.mark.parametrize("version", ["2026-12-28-knn", "no-such-version"])
def test_refuses_unknown_or_cleaned_up_models(
    two_models: mongomock.Database, monkeypatch: pytest.MonkeyPatch, version: str
) -> None:
    monkeypatch.setattr("sys.argv", ["set_champion", version])
    assert set_champion.main() == 1
    assert champions(two_models) == ["2027-01-10-gradient_boosting"]


def test_list_shows_newest_first(
    two_models: mongomock.Database,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    monkeypatch.setattr("sys.argv", ["set_champion", "--list"])
    assert set_champion.main() == 0
    lines = capsys.readouterr().out.splitlines()[1:]
    assert lines[0].startswith("2027-01-10-gradient_boosting")
    assert lines[0].endswith("champion")
    assert lines[2].endswith("file cleaned up")
