from datetime import datetime, timedelta

import pytest
from django.core.cache import cache

from routing import weather_loader
from routing.open_meteo import WeatherError
from routing.tests.conftest import CHICAGO, CHICAGO_ZONE, local_time
from routing.tomtom import NoRouteError, RoutingError


def test_full_trip(post):
    response = post()
    trip = response.json()

    assert response.status_code == 200
    assert [r["name"] for r in trip["routes"]] == ["Route A", "Route B", "Route C"]
    # Route A is fastest, but its middle is Severe: 38 mph wind with over 40,000 lb.
    assert trip["recommendation"] == {
        "route": "Route B",
        "reason": "About the same weather risk as Route C, 1h 0m shorter.",
        "ranking": ["Route B", "Route C", "Route A"],
    }
    assert trip["warnings"] == []
    assert trip["weather"]["complete"] is True
    assert trip["weather"]["next_load_in_seconds"] is None

    route = trip["routes"][0]
    assert route["miles_by_level"] == {
        "low": 950,
        "moderate": 0,
        "high": 0,
        "severe": 50,
        "no_travel": 0,
        "unknown": 0,
    }
    assert route["average_risk"] == 0.15
    assert route["average_speed_mph"] == 66.7
    assert route["line"][0] == [-87.63, 41.88, 0, 0]
    assert len(route["checkpoints"]) == 21


def test_checkpoint_details(post):
    middle = post().json()["routes"][0]["checkpoints"][10]

    assert middle["miles"] == 500
    assert middle["risk"] == "severe"
    assert middle["weather"] == {
        "wind": {"mph": 38, "risk": "severe"},
        "rain": {"in_per_hr": 0.15, "risk": "moderate"},
        "snow": {"in_per_hr": 0, "risk": "low"},
        "gusts_mph": 50,
        "hazards": ["wind", "rain"],
        "multiple_hazards": True,
    }


def test_lighter_load_changes_the_risk(post):
    middle = post(load_lb=40_000).json()["routes"][0]["checkpoints"][10]

    assert middle["risk"] == "high"


def test_departure_is_local_time_at_the_origin(post, tomtom):
    departure = local_time(days=2)
    trip = post(departure=departure).json()

    sent_to_tomtom = tomtom.calls[0][2]
    assert sent_to_tomtom.tzinfo == CHICAGO_ZONE
    assert sent_to_tomtom.strftime("%Y-%m-%dT%H:%M") == departure
    assert trip["departure"].startswith(departure)


def test_arrival_is_local_time_at_the_destination(post):
    trip = post().json()
    arrival = trip["routes"][0]["arrival"]

    assert arrival["zone"] in ("MST", "MDT")
    assert datetime.fromisoformat(arrival["local"]) == datetime.fromisoformat(arrival["utc"])
    drive = datetime.fromisoformat(arrival["utc"]) - datetime.fromisoformat(trip["departure"])
    assert drive == timedelta(hours=15)


@pytest.mark.parametrize(
    "load_lb, warned", [(0, False), (45_000, False), (45_001, True), (80_000, True)]
)
def test_overweight_warning(post, load_lb, warned):
    response = post(load_lb=load_lb)

    assert response.status_code == 200
    assert bool(response.json()["warnings"]) == warned


@pytest.mark.parametrize(
    "field, value",
    [
        ("origin", None),
        ("origin", "Chicago"),
        ("origin", {**CHICAGO, "lat": 91}),
        ("origin", {**CHICAGO, "lat": "nan"}),
        ("destination", None),
        ("destination", CHICAGO),
        ("departure", None),
        ("departure", "tomorrow"),
        ("departure", "2026-12-28T08:00Z"),  # Must be local time, without a zone.
        ("departure", local_time(minutes=-10)),
        ("departure", local_time(days=14)),
        ("load_lb", None),
        ("load_lb", -1),
        ("load_lb", 80_001),
        ("load_lb", "heavy"),
        ("interval_miles", None),
        ("interval_miles", 30),
    ],
)
def test_bad_input_is_rejected_before_any_outside_call(post, tomtom, field, value):
    response = post(**{field: value})

    assert response.status_code == 400
    assert field in response.json()
    assert tomtom.calls == []


def test_leaving_now_is_allowed(post):
    assert post(departure=local_time()).status_code == 200


def test_routes_and_forecasts_are_reused(post, tomtom, open_meteo):
    departure = local_time(days=1)
    post(departure=departure)
    places = len(open_meteo.places)

    post(departure=departure)
    assert (len(tomtom.calls), len(open_meteo.places)) == (1, places)

    # A new load can change the roads a truck may use, but not the weather.
    post(departure=departure, load_lb=20_000)
    assert (len(tomtom.calls), len(open_meteo.places)) == (2, places)


def test_long_trip_starts_with_an_early_result_and_ends_exact(
    post, tomtom, open_meteo, monkeypatch
):
    departure = local_time(days=1)
    exact = post(departure=departure).json()

    cache.clear()
    open_meteo.places.clear()
    monkeypatch.setattr(weather_loader, "MAX_NEW_PLACES", 20)
    early = post(departure=departure).json()

    assert early["weather"]["complete"] is False
    assert early["weather"]["loaded_places"] == 20
    assert early["weather"]["next_load_in_seconds"] == 1
    assert early["recommendation"]["route"] is not None
    for route in early["routes"]:
        risks = [checkpoint["risk"] for checkpoint in route["checkpoints"]]
        assert "loading" in risks  # Never shown as Low.
        assert risks[0] != "loading"
        assert risks[-1] != "loading"
        assert sum(route["miles_by_level"].values()) == pytest.approx(1000)
        assert route["miles_by_level"]["unknown"] == 0

    latest = early
    while not latest["weather"]["complete"]:
        latest = post(departure=departure).json()

    assert latest == exact
    assert len(open_meteo.places) == len(set(open_meteo.places))  # Nothing was loaded twice.


def test_busy_weather_service_still_shows_the_routes(post, open_meteo):
    open_meteo.busy = True
    trip = post().json()

    assert len(trip["routes"]) == 3
    assert trip["recommendation"]["route"] is None
    assert trip["weather"]["loaded_places"] == 0
    assert trip["weather"]["next_load_in_seconds"] == 30
    assert {c["risk"] for route in trip["routes"] for c in route["checkpoints"]} == {"loading"}


@pytest.mark.parametrize(
    "service, error, status",
    [
        ("tomtom", NoRouteError("No truck route."), 422),
        ("tomtom", RoutingError("Routing is down."), 502),
        ("open_meteo", WeatherError("Weather is down."), 502),
    ],
)
def test_outside_failures_give_a_clear_error(post, tomtom, open_meteo, service, error, status):
    {"tomtom": tomtom, "open_meteo": open_meteo}[service].error = error
    response = post()

    assert response.status_code == status
    assert response.json() == {"detail": str(error)}


def test_fewer_routes_are_explained(post, tomtom):
    tomtom.route_count = 2
    trip = post().json()

    assert len(trip["routes"]) == 2
    assert trip["warnings"] == ["Only 2 routes were found for this trip."]


def test_main_route_comes_without_weather(post, tomtom, open_meteo):
    departure = local_time(days=1)
    response = post("/api/main-route/", departure=departure)
    route = response.json()

    assert response.status_code == 200
    assert (route["name"], route["miles"], route["has_ferry"]) == ("Main route", 1000, True)
    assert route["arrival"] == post(departure=departure).json()["routes"][0]["arrival"]
    assert "average_risk" not in route  # Nothing may look safe before the weather is known.
    post("/api/main-route/", departure=departure)
    assert len(tomtom.main_calls) == 1


def test_main_route_checks_its_input_and_reports_failures(post, tomtom):
    assert post("/api/main-route/", load_lb=-1).status_code == 400
    assert tomtom.main_calls == []

    tomtom.error = NoRouteError("No truck route.")
    assert post("/api/main-route/").status_code == 422
