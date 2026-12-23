"""
protection.py: a cap on requests per visitor, and security headers on every answer.

Who calls this:  main.py adds protect() around all routes.
Why it exists:   the API is open to anyone, on a small free server and a small free
                 database. One script in a loop must not take the site down for others.

The counts live in this process's memory: enough for one server, and nothing about
visitors is ever stored. With several servers, each one would allow the limit.
"""

import ipaddress
import logging
import threading
import time
from collections.abc import Awaitable, Callable

from fastapi import Request, Response
from fastapi.responses import JSONResponse

from app.config import settings

logger = logging.getLogger(__name__)

WINDOW_S = 60
SECURITY_HEADERS = {
    "X-Content-Type-Options": "nosniff",  # never guess a file type
    "X-Frame-Options": "DENY",  # no other site may show the API in a frame
    "Referrer-Policy": "no-referrer",
}


class RateLimiter:
    """Counts requests per visitor in the current minute, then starts again."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._window = 0
        self._counts: dict[str, int] = {}

    def allow(self, visitor: str, limit: int) -> bool:
        """Count one request. False once this visitor is over the limit for this minute."""
        window = int(time.monotonic() // WINDOW_S)
        with self._lock:
            if window != self._window:
                self._window, self._counts = window, {}  # also keeps the memory small
            count = self._counts.get(visitor, 0) + 1
            self._counts[visitor] = count
        return count <= limit

    def reset(self) -> None:
        with self._lock:
            self._counts = {}


limiter = RateLimiter()
_warned_about_proxy = False


def visitor_key(request: Request) -> str | None:
    """Who is asking: an IPv4 address, or an IPv6 /64 (one home or phone has a whole one).

    On a hosting service, the direct caller is the host's own proxy. Each proxy
    adds the address it was called from at the END of X-Forwarded-For, and anything
    before that can be made up by the caller. So with TRUSTED_PROXIES=1 the last
    address counts, with 2 the one before it.

    None = unknown, so no limit: with TRUSTED_PROXIES=0 but a proxy in front, everyone
    would share one address, and one busy minute would lock out all visitors.
    """
    global _warned_about_proxy
    # a caller can send the header too, and then there are two: read them as one list
    forwarded = ",".join(request.headers.getlist("x-forwarded-for"))
    address = request.client.host if request.client else ""
    if settings.trusted_proxies:
        hops = [hop.strip() for hop in forwarded.split(",") if hop.strip()]
        if len(hops) >= settings.trusted_proxies:
            address = hops[-settings.trusted_proxies]
    elif forwarded:
        if not _warned_about_proxy:
            _warned_about_proxy = True
            logger.warning(
                "Requests arrive through a proxy but TRUSTED_PROXIES is 0: the limit "
                "per visitor is off. This one's X-Forwarded-For has %d address(es).",
                len(forwarded.split(",")),
            )
        return None
    try:
        ip = ipaddress.ip_address(address)
    except ValueError:
        return address
    if ip.version == 6 and ip.ipv4_mapped:  # ::ffff:203.0.113.5 is that IPv4 address
        return str(ip.ipv4_mapped)
    if ip.version == 6:
        return str(ipaddress.ip_network(f"{ip}/64", strict=False))
    return str(ip)


async def protect(
    request: Request, call_next: Callable[[Request], Awaitable[Response]]
) -> Response:
    """Refuse a visitor over the limit with 429, and add the security headers."""
    limit = settings.requests_per_minute
    visitor = visitor_key(request) if limit else None
    if visitor is not None and not limiter.allow(visitor, limit):
        response: Response = JSONResponse(
            {
                "error": {
                    "code": "TOO_MANY_REQUESTS",
                    "message": "Too many requests. Please wait a minute and try again.",
                }
            },
            status_code=429,
            headers={"Retry-After": str(WINDOW_S)},
        )
    else:
        response = await call_next(request)
    for name, value in SECURITY_HEADERS.items():
        response.headers.setdefault(name, value)
    return response
