"""Finds places and truck routes with the TomTom API.

Everything TomTom-specific stays in this file. The rest of the app only sees
`Place` and lists of `RoutePoint`.
"""

import math
from bisect import bisect_left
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
TIMEOUT_S = 30
COUNTRIES = "US,CA"

ROUTE_COUNT = 3
MAX_TRUCK_SPEED_MPH = 65
EMPTY_TRUCK_LB = 35_000  # Typical tractor and empty trailer.

# How far sideways a detour goes, as a share of the start-to-end distance.
DETOUR_OFFSET = 0.15

METERS_PER_MILE = 1609.344
KM_PER_MILE = 1.609344
KG_PER_LB = 0.45359237


class RoutingError(Exception):
    """TomTom could not answer. The message is safe to show to the user."""


class NoRouteError(RoutingError):
    """TomTom answered, but a truck cannot drive between these places."""


@dataclass(frozen=True)
class Place:
    name: str
    lat: float
    lon: float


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

    def find_routes(
        self, origin: Place, destination: Place, departure: datetime, load_lb: float
    ) -> list[list[RoutePoint]]:
        """Return up to 3 truck routes, TomTom's preferred one first."""
        routes = self._request_routes(
            [origin, destination], departure, load_lb, alternatives=ROUTE_COUNT - 1
        )
        for via in _detour_places(routes[0]):
            if len(routes) >= ROUTE_COUNT:
                break
            try:
                routes += self._request_routes([origin, via, destination], departure, load_lb)
            except RoutingError:
                continue  # A detour is only a bonus, so keep the routes we have.
        return routes[:ROUTE_COUNT]

    def _request_routes(
        self, stops: Sequence[Place], departure: datetime, load_lb: float, alternatives: int = 0
    ) -> list[list[RoutePoint]]:
        # TomTom needs a time that is still ahead when the request reaches it.
        departure = max(departure, datetime.now(timezone.utc) + timedelta(minutes=1))
        locations = ":".join(f"{stop.lat:.6f},{stop.lon:.6f}" for stop in stops)
        data = self._get(
            f"/routing/1/calculateRoute/{locations}/json",
            {
                "departAt": departure.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
                "maxAlternatives": alternatives,
                "extendedRouteRepresentation": ["distance", "travelTime"],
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
        except requests.RequestException:
            # "from None" drops the original error, whose text contains the API key.
            raise RoutingError("The routing service is not reachable. Try again.") from None

        if response.status_code == 400 and path.startswith("/routing"):
            raise NoRouteError("No truck route was found between these places.")
        if response.status_code != 200:
            raise RoutingError(f"The routing service failed (error {response.status_code}).")
        return response.json()


def parse_route(route: dict) -> list[RoutePoint]:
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
    return points


def _between(start: float, end: float, share: float) -> float:
    return start + (end - start) * share


def _distance_so_far(locations: Sequence[tuple[float, float]]) -> list[float]:
    """Miles from the first location to each location, along the line."""
    steps = (distance_miles(a, b) for a, b in zip(locations, locations[1:]))
    return list(accumulate(steps, initial=0.0))


def _detour_places(route: Sequence[RoutePoint]) -> list[Place]:
    """One place on each side of the middle of the route."""
    start, middle, end = route[0], route[len(route) // 2], route[-1]
    # A degree of longitude is shorter than a degree of latitude away from the equator.
    shrink = math.cos(math.radians(middle.lat))
    north = (end.lat - start.lat) * DETOUR_OFFSET
    east = (end.lon - start.lon) * shrink * DETOUR_OFFSET
    return [
        Place("Detour", middle.lat + side * east, middle.lon - side * north / shrink)
        for side in (1, -1)
    ]
