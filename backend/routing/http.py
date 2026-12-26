"""Shared setup for calls to outside APIs."""

from typing import Collection

import requests
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry

TOO_MANY_REQUESTS = 429


def session_with_retries(retry_on: Collection[int]) -> requests.Session:
    """A session that tries again when a service answers with one of these statuses."""
    session = requests.Session()
    retries = Retry(total=2, backoff_factor=0.5, status_forcelist=retry_on, raise_on_status=False)
    session.mount("https://", HTTPAdapter(max_retries=retries))
    return session
