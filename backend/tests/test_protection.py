"""
test_protection.py: checks the request cap per visitor and the security headers.

Why it exists: a cap that counts the wrong address either blocks everyone at once
(all visitors look like one proxy) or nobody (the caller makes up an address).
"""

import pytest
from fastapi.testclient import TestClient

from app import protection
from app.config import settings

URL = "/api/hotspots"
ORIGIN = {"Origin": "http://localhost:3000"}


@pytest.fixture(autouse=True)
def three_a_minute(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(settings, "requests_per_minute", 3)
    monkeypatch.setattr(protection.time, "monotonic", lambda: 1000.0)
    protection.limiter.reset()


def ask(client: TestClient, forwarded: str | None = None) -> int:
    headers = {"X-Forwarded-For": forwarded} if forwarded else {}
    return client.get(URL, headers=headers).status_code


def test_fourth_request_in_a_minute_is_refused(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    assert [ask(client) for _ in range(4)] == [200, 200, 200, 429]
    refused = client.get(URL, headers=ORIGIN)
    assert refused.json()["error"]["code"] == "TOO_MANY_REQUESTS"
    assert refused.headers["retry-after"] == "60"
    # without this header the browser would hide the answer from the website
    assert refused.headers["access-control-allow-origin"] == ORIGIN["Origin"]

    monkeypatch.setattr(protection.time, "monotonic", lambda: 1061.0)
    assert ask(client) == 200  # a new minute


def test_behind_a_proxy_each_visitor_has_their_own_count(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(settings, "trusted_proxies", 1)
    assert [ask(client, "203.0.113.5") for _ in range(4)][-1] == 429
    assert ask(client, "203.0.113.6") == 200
    # a made-up address in front doesn't help: only the proxy's own entry counts
    assert ask(client, "198.51.100.1, 203.0.113.5") == 429
    # nor does a header of one's own next to the proxy's
    two_headers = [("X-Forwarded-For", "198.51.100.1"), ("X-Forwarded-For", "203.0.113.5")]  # fmt: skip
    assert client.get(URL, headers=two_headers).status_code == 429


def test_ipv4_written_as_ipv6_is_still_one_visitor_each(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(settings, "trusted_proxies", 1)
    assert {ask(client, f"::ffff:203.0.113.{n}") for n in range(8)} == {200}
    assert [ask(client, "::ffff:203.0.113.9") for _ in range(4)][-1] == 429
    assert ask(client, "203.0.113.9") == 429  # the same visitor, written the short way


def test_one_ipv6_network_is_one_visitor(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(settings, "trusted_proxies", 1)
    answers = [ask(client, f"2001:db8:1:2::{n}") for n in range(1, 5)]
    assert answers == [200, 200, 200, 429]
    assert ask(client, "2001:db8:1:3::1") == 200


def test_an_unexpected_proxy_does_not_lock_everyone_out(client: TestClient) -> None:
    assert {ask(client, f"203.0.113.{n}") for n in range(8)} == {200}


def test_zero_turns_the_limit_off(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(settings, "requests_per_minute", 0)
    assert {ask(client) for _ in range(8)} == {200}


def test_every_answer_has_the_security_headers(client: TestClient) -> None:
    for url in (URL, "/api/no-such-page"):
        headers = client.get(url).headers
        assert headers["x-content-type-options"] == "nosniff"
        assert headers["x-frame-options"] == "DENY"
