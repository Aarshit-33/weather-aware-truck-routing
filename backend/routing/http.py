"""Shared setup for calls to outside APIs."""

from collections.abc import Collection

import requests
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry

TOO_MANY_REQUESTS = 429


def session_with_retries(retry_on: Collection[int]) -> requests.Session:
    """A session that tries again when a service answers with one of these statuses.

    A service that gives no answer in time is not asked again: the user has waited enough.
    """
    session = requests.Session()
    retries = Retry(
        total=2,
        read=0,
        backoff_factor=0.5,
        status_forcelist=retry_on,
        raise_on_status=False,
        # Otherwise it waits as long as a busy service asks for, which can be hours.
        respect_retry_after_header=False,
    )
    session.mount("https://", HTTPAdapter(max_retries=retries))
    return session
