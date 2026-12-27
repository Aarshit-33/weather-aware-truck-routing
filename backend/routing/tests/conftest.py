"""Stand-ins for the outside APIs, shared by the API tests."""

from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

import pytest
from django.core.cache import cache, caches

from routing import services
from routing.checkpoints import RoutePoint
from routing.open_meteo import FetchResult, HourlyForecast
from routing.tomtom import FoundRoute

CHICAGO_ZONE = ZoneInfo("America/Chicago")
CHICAGO = {"name": "Chicago, IL", "lat": 41.88, "lon": -87.63}
DENVER = {"name": "Denver, CO", "lat": 39.74, "lon": -104.98}


def straight_route(hours, bend):
    """A 1,000 mile route from Chicago to Denver, bent sideways in the middle."""
    return [
        RoutePoint(41.88, -87.63, 0, 0),
        RoutePoint(40.81 + bend, -96.3, 500, hours * 1800),
        RoutePoint(39.74, -104.98, 1000, hours * 3600),
    ]


class FakeTomTom:
    def __init__(self):
        self.calls = []
        self.main_calls = []
        self.route_count = 3
        self.hours = (15, 17, 18)
        self.error = None

    def find_routes(self, *args):
        self.calls.append(args)
        if self.error:
            raise self.error
        found = [straight_route(h, bend) for h, bend in zip(self.hours, (0, 1, -1), strict=True)]
        return [FoundRoute(points, has_ferry=False) for points in found[: self.route_count]]

    def find_main_route(self, *args):
        self.main_calls.append(args)
        if self.error:
            raise self.error
        return FoundRoute(straight_route(15, bend=0), has_ferry=True)


class FakeOpenMeteo:
    """38 mph wind at the middle of the first route, `wind_mph` everywhere else."""

    def __init__(self):
        self.wind_mph = 5
        self.places = []  # Every place that was asked for.
        self.error = None
        self.busy = False

    def fetch(self, places, start, end):
        if self.error:
            raise self.error
        if self.busy:
            return FetchResult({}, wait_seconds=30)
        self.places += places
        hours = (end - start) // timedelta(hours=1)
        forecasts = {}
        for lat, lon in places:
            stormy = (lat, lon) == (40.8, -96.3)
            forecasts[lat, lon] = HourlyForecast(
                start,
                wind_mph=[38 if stormy else self.wind_mph] * hours,
                gusts_mph=[50] * hours,
                rain_in=[0.15 if stormy else 0] * hours,
                snow_in=[0] * hours,
            )
        return FetchResult(forecasts, None)


@pytest.fixture(autouse=True)
def fresh_credits():
    caches["limits"].clear()
    caches["browser_weather"].clear()


@pytest.fixture
def tomtom(monkeypatch):
    fake = FakeTomTom()
    monkeypatch.setattr(services, "tomtom_client", lambda: fake)
    cache.clear()
    caches["routes"].clear()
    return fake


@pytest.fixture
def open_meteo(monkeypatch):
    fake = FakeOpenMeteo()
    monkeypatch.setattr(services, "open_meteo_client", lambda: fake)
    return fake


@pytest.fixture
def post(client, tomtom, open_meteo):
    """Send a valid trip, with some fields changed. A field set to None is left out."""

    def send(url="/api/trips/", **changes):
        trip = {
            "origin": CHICAGO,
            "destination": DENVER,
            "departure": local_time(days=1),
            "load_lb": 42_000,
            "interval_miles": 50,
            **changes,
        }
        body = {key: value for key, value in trip.items() if value is not None}
        return client.post(url, body, content_type="application/json")

    return send


def local_time(**ahead):
    """A time in Chicago, written the way the form sends it."""
    return (datetime.now(CHICAGO_ZONE) + timedelta(**ahead)).strftime("%Y-%m-%dT%H:%M")
