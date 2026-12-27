"""Limits how much one visitor can use per day.

The outside services are free only up to a limit that all visitors share, so
nobody should be able to use it up alone.
"""

from datetime import datetime, timezone
from hashlib import sha256

from django.conf import settings
from django.core.cache import caches
from rest_framework.exceptions import Throttled
from rest_framework.request import Request
from rest_framework.throttling import BaseThrottle

DAY_S = 24 * 60 * 60


def use_credit(request: Request, kind: str, question: str, free_repeat_s: int) -> None:
    """Take one of the visitor's credits for today, or raise an error if none are left.

    Asking the same question again within `free_repeat_s` is free. The page does that
    itself: one trip needs several requests, and more while its weather is loading.
    """
    cache = caches["limits"]
    # The network address of the visitor. How many proxies to trust is in the settings.
    visitor = BaseThrottle().get_ident(request)
    paid_key = _key("paid", kind, visitor, question)
    if cache.get(paid_key):
        return

    today = datetime.now(timezone.utc).date().isoformat()
    used_key = _key("used", kind, visitor, today)
    cache.add(used_key, 0, DAY_S)
    if cache.get(used_key, 0) >= settings.DAILY_CREDITS:
        raise Throttled(
            detail=f"You have used all {settings.DAILY_CREDITS} {kind} for today. "
            "Try again tomorrow."
        )
    # Requests for one trip arrive at the same time, but only one of them can add the key.
    if cache.add(paid_key, True, free_repeat_s):
        cache.incr(used_key)


def _key(*parts: str) -> str:
    return sha256("|".join(parts).encode()).hexdigest()
