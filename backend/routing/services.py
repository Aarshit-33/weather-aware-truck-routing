"""Connects the views to the outside APIs, with caching to stay within free limits.

The cache lives in the server's memory and is shared by all users.
"""

from functools import lru_cache
from hashlib import sha256

from django.conf import settings
from django.core.cache import cache, caches
from django.core.exceptions import ImproperlyConfigured

from routing.geo import simplify_line
from routing.heatmap import build_heatmap
from routing.json_output import heatmap_to_json, main_route_to_json, trip_to_json
from routing.open_meteo import OpenMeteoClient
from routing.tomtom import FoundRoute, Place, TomTomClient
from routing.trip_planner import Route, TripRequest, plan_trip
from routing.weather_loader import WeatherLoader

PLACES_CACHE_S = 24 * 60 * 60
ROUTES_CACHE_S = 10 * 60

# About 160 feet. Not visible on the map, but removes most of the points.
LINE_TOLERANCE_DEG = 0.0005


@lru_cache
def tomtom_client() -> TomTomClient:
    if not settings.TOMTOM_API_KEY:
        raise ImproperlyConfigured("Add TOMTOM_API_KEY to backend/.env")
    return TomTomClient(settings.TOMTOM_API_KEY)


@lru_cache
def open_meteo_client() -> OpenMeteoClient:
    return OpenMeteoClient()


def search_places(query: str) -> list[Place]:
    """Find places, remembering past searches: "Chicago" and " chicago " count as one."""
    query = normalize_query(query)
    return cache.get_or_set(
        _cache_key("places", query), lambda: tomtom_client().search_places(query), PLACES_CACHE_S
    )


def normalize_query(query: str) -> str:
    return " ".join(query.lower().split())


def preview_trip(trip: TripRequest) -> dict:
    """The main route without weather. Much faster than the full comparison."""
    question = _route_question(trip)
    route = caches["routes"].get_or_set(
        _cache_key("main-route", repr(question)),
        lambda: _to_route(tomtom_client().find_main_route(*question)),
        ROUTES_CACHE_S,
    )
    return main_route_to_json(trip, route)


def analyze_trip(trip: TripRequest) -> dict:
    """Plan a trip with the weather loaded so far, plus the next step of it."""
    return trip_to_json(trip, plan_trip(trip, _find_routes(trip), _weather_loader()))


def analyze_heatmap(trip: TripRequest) -> dict:
    """Weather risk around the routes of a trip, for all hours at once."""
    return heatmap_to_json(trip, build_heatmap(trip, _find_routes(trip), _weather_loader()))


def _weather_loader() -> WeatherLoader:
    return WeatherLoader(open_meteo_client(), cache)


def _find_routes(trip: TripRequest) -> list[Route]:
    question = _route_question(trip)
    return caches["routes"].get_or_set(
        _cache_key("routes", repr(question)),
        lambda: [_to_route(found) for found in tomtom_client().find_routes(*question)],
        ROUTES_CACHE_S,
    )


def _route_question(trip: TripRequest) -> tuple:
    """The parts of a trip that decide its routes."""
    return trip.origin, trip.destination, trip.departure, trip.load_lb


def _to_route(found: FoundRoute) -> Route:
    line = simplify_line(found.points, LINE_TOLERANCE_DEG)
    return Route(found.points, line, found.has_ferry)


def _cache_key(kind: str, text: str) -> str:
    return f"{kind}:{sha256(text.encode()).hexdigest()}"
