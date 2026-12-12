"""
test_health.py: checks that GET /api/health reports the database state honestly.

Why it exists: v1 crashed when MongoDB was down; v2 must answer 503 instead.
The database is faked with monkeypatch, so these tests never touch Atlas.
"""

import pytest
from fastapi.testclient import TestClient

from app import db
from app.main import app

client = TestClient(app)


def test_health_ok_when_database_answers(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(db, "ping", lambda: True)
    response = client.get("/api/health")
    assert response.status_code == 200
    assert response.json()["db"] == "connected"


def test_health_reports_down_instead_of_crashing(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(db, "ping", lambda: False)
    response = client.get("/api/health")
    assert response.status_code == 503
    assert response.json()["status"] == "down"
