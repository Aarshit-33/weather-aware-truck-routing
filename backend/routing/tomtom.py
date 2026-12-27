"""Finds places and truck routes with the TomTom API.

Everything TomTom-specific stays in this file. The rest of the app only sees
`Place` and lists of `RoutePoint`.
"""

import math
from bisect import bisect_left
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from itertools import accumulate
from typing import Sequence
from urllib.parse import quote

import requests

from routing.checkpoints import RoutePoint
from routing.geo import distance_miles
from routing.http import session_with_retries

BASE_URL = "https://api.tomtom.com"
# TomTom stops by itself after about 30 seconds.
TIMEOUT_S = 35
COUNTRIES = "US,CA"

ROUTE_COUNT = 3
MAX_TRUCK_SPEED_MPH = 65
EMPTY_TRUCK_LB = 35_000  # Typical tractor and empty trailer.

# Above this straight-line distance, TomTom runs out of time when asked for alternatives.
LONG_TRIP_MILES = 3000

# Where a detour may pass: how far along the direct line, and how far to its side,
# both as a share of the start-to-end distance. The next is tried if there is no road.
DETOURS = ((1 / 2, 0.15), (1 / 3, 0.075), (2 / 3, 0.075))

METERS_PER_MILE = 1609.344
KM_PER_MILE = 1.609344
KG_PER_LB = 0.45359237


TOO_SLOW = "The routing service took too long. This trip may be too long for it."


class RoutingError(Exception):
    """TomTom could not answer. The message is safe to show to the user."""


class TooSlowError(RoutingError):
    """TomTom ran out of time, which happens on very long trips."""


class NoRouteError(RoutingError):
    """TomTom answered, but a truck cannot drive between these places."""


@dataclass(frozen=True)
class Place:
    name: str
    lat: float
    lon: float


@dataclass(frozen=True)
class FoundRoute:
    points: list[RoutePoint]
    has_ferry: bool


class TomTomClient:
    def __init__(self, api_key: str, session: requests.Session | None = None):
        self._api_key = api_key
        self._session = session or session_with_retries(retry_on=(429, 502, 503))

    def search_places(self, query: str, limit: int = 5) -> list[Place]:
        """Find places that match what the user typed, best match first."""
        data = self._get(
            f"/search/2/search/{quote(query, safe='')}.json",
            {
                "limit": limit,
                "countrySet": COUNTRIES,
                "typeahead": "true",  # Matches half-typed names: "Chica" finds Chicago.
                "idxSet": "Geo,PAD,Addr,Str",  # Places and addresses, no businesses.
            },
        )
        return [
            Place(
                name=result["address"]["freeformAddress"],
                lat=result["position"]["lat"],
                lon=result["position"]["lon"],
            )
            for result in data.get("results", [])
        ]

    def find_main_route(
        self, origin: Place, destination: Place, departure: datetime, load_lb: float
    ) -> FoundRoute:
        """Return only TomTom's preferred route, which is much faster than three."""
        return self._request_routes([origin, destination], departure, load_lb)[0]

    def find_routes(
        self, origin: Place, destination: Place, departure: datetime, load_lb: float
    ) -> list[FoundRoute]:
        """Return up to 3 truck routes, TomTom's preferred one first."""
        ends = [(place.lat, place.lon) for place in (origin, destination)]
        if distance_miles(*ends) > LONG_TRIP_MILES:
            return self._find_separately(origin, destination, departure, load_lb)
        try:
            routes = self._request_routes(
                [origin, destination], departure, load_lb, alternatives=ROUTE_COUNT - 1
            )
        except TooSlowError:
            return self._find_separately(origin, destination, departure, load_lb)

        if len(routes) < ROUTE_COUNT:
            routes += self._find_detours(origin, destination, departure, load_lb)
        return routes[:ROUTE_COUNT]

    def _find_separately(
        self, origin: Place, destination: Place, departure: datetime, load_lb: float
    ) -> list[FoundRoute]:
        """Ask for the main route and both detours at the same time."""
        with ThreadPoolExecutor() as pool:
            detours = pool.submit(self._find_detours, origin, destination, departure, load_lb)
            main_route = self.find_main_route(origin, destination, departure, load_lb)
            return [main_route, *detours.result()]

    def _find_detours(
        self, origin: Place, destination: Place, departure: datetime, load_lb: float
    ) -> list[FoundRoute]:
        """Up to two routes, one that passes on each side of the direct line."""

        def find(side: int) -> list[FoundRoute]:
            for along, sideways in DETOURS:
                via = _detour_place(origin, destination, along, side * sideways)
                try:
                    return self._request_routes([origin, via, destination], departure, load_lb)
                except NoRouteError:
                    continue
                except RoutingError:
                    break
            return []  # A detour is only a bonus, so one that fails is left out.

        with ThreadPoolExecutor() as pool:
            return [route for routes in pool.map(find, (1, -1)) for route in routes]

    def _request_routes(
        self, stops: Sequence[Place], departure: datetime, load_lb: float, alternatives: int = 0
    ) -> list[FoundRoute]:
        # TomTom needs a time that is still ahead when the request reaches it.
        departure = max(departure, datetime.now(timezone.utc) + timedelta(minutes=1))
        locations = ":".join(f"{stop.lat:.6f},{stop.lon:.6f}" for stop in stops)
        data = self._get(
            f"/routing/1/calculateRoute/{locations}/json",
            {
                "departAt": departure.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
                "maxAlternatives": alternatives,
                "extendedRouteRepresentation": ["distance", "travelTime"],
                "sectionType": "ferry",
                "travelMode": "truck",
                "vehicleCommercial": "true",
                "vehicleMaxSpeed": round(MAX_TRUCK_SPEED_MPH * KM_PER_MILE),
                "vehicleWeight": round((EMPTY_TRUCK_LB + load_lb) * KG_PER_LB),
            },
        )
        if not data.get("routes"):
            raise NoRouteError("No truck route was found between these places.")
        return [parse_route(route) for route in data["routes"]]

    def _get(self, path: str, params: dict) -> dict:
        try:
            response = self._session.get(
                BASE_URL + path, params={**params, "key": self._api_key}, timeout=TIMEOUT_S
            )
        # "from None" drops the original error, whose text contains the API key.
        except requests.Timeout:
            raise TooSlowError(TOO_SLOW) from None
        except requests.RequestException:
            raise RoutingError("The routing service is not reachable. Try again.") from None

        if response.status_code == 500 and "time limit" in response.text:
            raise TooSlowError(TOO_SLOW)
        if response.status_code == 400 and path.startswith("/routing"):
            raise NoRouteError("No truck route was found between these places.")
        if response.status_code in (403, 429):
            raise RoutingError(
                "The routing service refused the request. Its free limit may be used up. "
                "Try again later."
            )
        if response.status_code != 200:
            raise RoutingError(f"The routing service failed (error {response.status_code}).")
        return response.json()


def parse_route(route: dict) -> FoundRoute:
    """Turn one TomTom route into points that all have miles and driving time.

    TomTom gives every point a location but only some of them a distance and time
    ("progress" entries). The points in between are estimated from the two nearest
    entries, according to how far along the road they are.
    """
    locations = [
        (point["latitude"], point["longitude"]) for leg in route["legs"] for point in leg["points"]
    ]
    progress = route.get("progress")
    if not progress:
        raise RoutingError("The routing service returned a route without travel times.")

    known_indexes = [entry["pointIndex"] for entry in progress]
    traveled = _distance_so_far(locations)

    points = []
    for index, (lat, lon) in enumerate(locations):
        position = min(max(bisect_left(known_indexes, index), 1), len(progress) - 1)
        before, after = progress[position - 1], progress[position]
        start, end = traveled[before["pointIndex"]], traveled[after["pointIndex"]]
        share = (traveled[index] - start) / (end - start) if end > start else 0.0

        meters = _between(before["distanceInMeters"], after["distanceInMeters"], share)
        seconds = _between(before["travelTimeInSeconds"], after["travelTimeInSeconds"], share)
        points.append(RoutePoint(lat, lon, meters / METERS_PER_MILE, seconds))

    has_ferry = any(section["sectionType"] == "FERRY" for section in route.get("sections", []))
    return FoundRoute(points, has_ferry)


def _between(start: float, end: float, share: float) -> float:
    return start + (end - start) * share


def _distance_so_far(locations: Sequence[tuple[float, float]]) -> list[float]:
    """Miles from the first location to each location, along the line."""
    steps = (distance_miles(a, b) for a, b in zip(locations, locations[1:]))
    return list(accumulate(steps, initial=0.0))


def _detour_place(start: Place, end: Place, along: float, sideways: float) -> Place:
    """A place beside the direct line. Positive `sideways` is to the left of the trip."""
    # A degree of longitude is shorter than a degree of latitude away from the equator.
    shrink = math.cos(math.radians((start.lat + end.lat) / 2))
    north = end.lat - start.lat
    east = (end.lon - start.lon) * shrink
    return Place(
        "Detour",
        start.lat + along * north + sideways * east,
        start.lon + (along * east - sideways * north) / shrink,
    )
