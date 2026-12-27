"""Django settings. Secrets and per-server values come from backend/.env."""

import os
from pathlib import Path

from django.core.management.utils import get_random_secret_key
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env", encoding="utf-8-sig")

TOMTOM_API_KEY = os.environ.get("TOMTOM_API_KEY", "")

# Django requires a secret key, but this app has no logins or sessions to sign,
# so a new random one on every start is fine.
SECRET_KEY = os.environ.get("DJANGO_SECRET_KEY") or get_random_secret_key()
DEBUG = os.environ.get("DJANGO_DEBUG", "false").lower() == "true"


def _list(name: str, default: str = "") -> list[str]:
    """A setting with several values, separated by commas."""
    return [value.strip() for value in os.environ.get(name, default).split(",") if value.strip()]


ALLOWED_HOSTS = _list("DJANGO_ALLOWED_HOSTS", "localhost,127.0.0.1")
# Render sets this to the address it gave the app.
ALLOWED_HOSTS += _list("RENDER_EXTERNAL_HOSTNAME")

# Websites that may call this API from a browser. Not needed when both share one address.
CORS_ALLOWED_ORIGINS = _list("CORS_ALLOWED_ORIGINS")

INSTALLED_APPS = ["corsheaders", "rest_framework", "routing"]
MIDDLEWARE = [
    "corsheaders.middleware.CorsMiddleware",
    "django.middleware.gzip.GZipMiddleware",
    "django.middleware.security.SecurityMiddleware",
    "django.middleware.common.CommonMiddleware",
]
ROOT_URLCONF = "config.urls"
WSGI_APPLICATION = "config.wsgi.application"

DATABASES: dict[str, dict] = {}  # Nothing is stored permanently.
MEMORY_CACHE = "django.core.cache.backends.locmem.LocMemCache"
CACHES = {
    # Place searches and forecasts: many small entries.
    "default": {"BACKEND": MEMORY_CACHE, "OPTIONS": {"MAX_ENTRIES": 5000}},
    # Routes: up to 40,000 points each, so only the latest trips are kept.
    "routes": {"BACKEND": MEMORY_CACHE, "LOCATION": "routes", "OPTIONS": {"MAX_ENTRIES": 20}},
    # Forecasts from visitors' browsers. Separate, so they cannot push out the shared ones.
    "browser_weather": {
        "BACKEND": MEMORY_CACHE,
        "LOCATION": "browser_weather",
        "OPTIONS": {"MAX_ENTRIES": 5000},
    },
    # Used credits. Separate, so that a full cache of forecasts cannot push them out.
    "limits": {"BACKEND": MEMORY_CACHE, "LOCATION": "limits", "OPTIONS": {"MAX_ENTRIES": 50_000}},
}
# How many trips, and how many places, one visitor can search per day.
DAILY_CREDITS = int(os.environ.get("DAILY_CREDITS", "200"))

USE_TZ = True
TIME_ZONE = "UTC"

REST_FRAMEWORK = {
    # How many proxies stand in front of this server. With a wrong number, visitors could
    # make up a new address for every request, or would all share one.
    "NUM_PROXIES": int(os.environ.get("DJANGO_PROXY_COUNT", "0")),
    # The API is public, so Django's login system is not needed.
    "DEFAULT_AUTHENTICATION_CLASSES": [],
    "DEFAULT_PERMISSION_CLASSES": [],
    "UNAUTHENTICATED_USER": None,
    "DEFAULT_RENDERER_CLASSES": ["rest_framework.renderers.JSONRenderer"],
    "DEFAULT_PARSER_CLASSES": ["rest_framework.parsers.JSONParser"],
    "EXCEPTION_HANDLER": "routing.errors.exception_handler",
}
