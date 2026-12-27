from datetime import datetime, timedelta, timezone

import pytest
import requests

from routing.tomtom import (
    NoRouteError,
    Place,
    RoutingError,
    TomTomClient,
    TooSlowError,
    parse_route,
)

CHICAGO = Place("Chicago, IL", 41.88, -87.63)
DENVER = Place("Denver, CO", 39.74, -104.99)
DEPARTURE = datetime(2099, 12, 28, 8, 0, tzinfo=timezone(timedelta(hours=-6)))
METERS_PER_MILE = 1609.344


class FakeResponse:
    def __init__(self, data, status_code=200):
        self.data = data
        self.status_code = status_code
        self.text = str(data)

    def json(self):
        return self.data


class FakeSession:
    """Returns prepared replies in order and remembers every request."""

    def __init__(self, *replies):
        self.replies = list(replies)
        self.requests = []

    def get(self, url, params, timeout):
        self.requests.append((url, params))
        reply = self.replies.pop(0)
        if isinstance(reply, Exception):
            raise reply
        return reply


def client(*replies):
    session = FakeSession(*replies)
    return TomTomClient("secret-key", session), session


def progress(index, miles, seconds):
    return {
        "pointIndex": index,
        "distanceInMeters": miles * METERS_PER_MILE,
        "travelTimeInSeconds": seconds,
    }


def tomtom_route(miles=100):
    """A straight route with 5 evenly spaced points. Only the ends and point 1 are timed."""
    longitudes = [-90.0, -89.9, -89.8, -89.7, -89.6]
    return {
        "legs": [{"points": [{"latitude": 40.0, "longitude": lon} for lon in longitudes]}],
        "progress": [
            progress(0, 0, 0),
            progress(1, miles / 4, 1200),
            progress(4, miles, 4800),
        ],
    }


def routes_reply(count):
    return FakeResponse({"routes": [tomtom_route(100 + i) for i in range(count)]})


def test_points_without_a_time_are_estimated():
    points = parse_route(tomtom_route()).points

    assert [p.miles for p in points] == pytest.approx([0, 25, 50, 75, 100])
    assert [p.drive_seconds for p in points] == pytest.approx([0, 1200, 2400, 3600, 4800])
    assert points[2].lon == -89.8  # Stays on the road.


def test_estimate_uses_distance_along_the_road_not_point_count():
    route = tomtom_route()
    route["progress"] = [progress(0, 0, 0), progress(4, 100, 4000)]
    route["legs"][0]["points"][1]["longitude"] = -89.96  # Now 10% of the way, not 25%.

    point = parse_route(route).points[1]

    assert point.miles == pytest.approx(10, abs=0.01)
    assert point.drive_seconds == pytest.approx(400, abs=0.5)


def test_route_with_two_legs_and_a_repeated_point():
    points = [{"latitude": 40.0, "longitude": lon} for lon in (-90.0, -89.9, -89.8)]
    route = {
        "legs": [{"points": points[:2]}, {"points": points[1:]}],
        "progress": [
            progress(0, 0, 0),
            progress(1, 5, 300),
            progress(2, 5, 300),
            progress(3, 10, 600),
        ],
    }

    assert [p.miles for p in parse_route(route).points] == pytest.approx([0, 5, 5, 10])


def test_route_without_travel_times_is_an_error():
    route = tomtom_route()
    del route["progress"]

    with pytest.raises(RoutingError, match="travel times"):
        parse_route(route)


def test_three_routes_need_one_request():
    tomtom, session = client(routes_reply(3))

    assert len(tomtom.find_routes(CHICAGO, DENVER, DEPARTURE, 42_000)) == 3
    assert len(session.requests) == 1


def test_route_request_describes_the_truck():
    tomtom, session = client(routes_reply(3))
    tomtom.find_routes(CHICAGO, DENVER, DEPARTURE, load_lb=42_000)
    url, params = session.requests[0]

    assert "/41.880000,-87.630000:39.740000,-104.990000/" in url
    assert params["departAt"] == "2099-12-28T14:00:00Z"
    assert params["travelMode"] == "truck"
    assert params["maxAlternatives"] == 2
    assert params["vehicleMaxSpeed"] == 105  # 65 mph
    assert params["vehicleWeight"] == 34_927  # 42,000 lb load + 35,000 lb truck


def test_a_departure_that_just_passed_is_sent_as_leaving_now():
    tomtom, session = client(routes_reply(3))
    now = datetime.now(timezone.utc)
    tomtom.find_routes(CHICAGO, DENVER, now - timedelta(minutes=4), 42_000)

    sent = datetime.fromisoformat(session.requests[0][1]["departAt"].replace("Z", "+00:00"))
    assert sent > now


def test_missing_routes_are_filled_with_detours_on_both_sides():
    tomtom, session = client(routes_reply(1), routes_reply(1), routes_reply(1))

    assert len(tomtom.find_routes(CHICAGO, DENVER, DEPARTURE, 42_000)) == 3
    detour_latitudes = [
        float(url.split("calculateRoute/")[1].split(":")[1].split(",")[0])
        for url, _ in session.requests[1:]
    ]
    assert min(detour_latitudes) < 40.81 < max(detour_latitudes)  # The middle is at 40.81.


def test_very_long_trip_asks_for_three_separate_routes():
    # TomTom runs out of time when asked for alternatives on this trip.
    st_johns, seattle = Place("Saint John's NL", 47.56, -52.71), Place("Seattle, WA", 47.6, -122.33)
    tomtom, session = client(routes_reply(1), routes_reply(1), routes_reply(1))

    assert len(tomtom.find_routes(seattle, st_johns, DEPARTURE, 42_000)) == 3
    assert [params["maxAlternatives"] for _, params in session.requests] == [0, 0, 0]


@pytest.mark.parametrize(
    "too_slow",
    [
        requests.ReadTimeout(),
        FakeResponse({"message": "exceeded the internal compute time limit"}, 500),
    ],
)
def test_too_slow_for_alternatives_still_finds_separate_routes(too_slow):
    tomtom, _ = client(too_slow, routes_reply(1), routes_reply(1), routes_reply(1))

    assert len(tomtom.find_routes(CHICAGO, DENVER, DEPARTURE, 42_000)) == 3


def test_too_slow_for_any_route_says_so_after_one_try():
    tomtom, session = client(requests.ReadTimeout())

    with pytest.raises(TooSlowError, match="took too long"):
        tomtom.find_main_route(CHICAGO, DENVER, DEPARTURE, 42_000)
    assert len(session.requests) == 1


def test_ferries_are_noticed():
    with_ferry = {**tomtom_route(), "sections": [{"sectionType": "FERRY"}]}

    assert parse_route(with_ferry).has_ferry
    assert not parse_route(tomtom_route()).has_ferry


@pytest.mark.parametrize("status", [403, 429])
def test_a_used_up_tomtom_limit_is_explained(status):
    tomtom, _ = client(FakeResponse({}, status_code=status))

    with pytest.raises(RoutingError, match="free limit may be used up"):
        tomtom.search_places("chicago")


def test_failed_detours_keep_the_routes_we_have():
    no_road = FakeResponse({}, status_code=400)
    tomtom, session = client(routes_reply(1), *[no_road] * 6)

    assert len(tomtom.find_routes(CHICAGO, DENVER, DEPARTURE, 42_000)) == 1
    assert len(session.requests) == 7  # Three places on each side were tried.


class RoadlessNorth:
    """No roads north of 42.5 degrees, so the first detour point on that side fails."""

    def __init__(self):
        self.detours = []

    def get(self, url, params, timeout):
        places = url.split("calculateRoute/")[1].split("/")[0].split(":")
        if len(places) == 2:
            return routes_reply(1)
        lat = float(places[1].split(",")[0])
        self.detours.append(lat)
        return FakeResponse({}, 400) if lat > 42.5 else routes_reply(1)


def test_detour_moves_closer_when_there_is_no_road():
    session = RoadlessNorth()
    routes = TomTomClient("key", session).find_routes(CHICAGO, DENVER, DEPARTURE, 42_000)

    assert len(routes) == 3
    north = [lat for lat in session.detours if lat > 41]
    assert len(north) == 2
    assert north[1] < north[0]


@pytest.mark.parametrize("reply", [FakeResponse({}, 400), FakeResponse({"routes": []})])
def test_no_route_between_places(reply):
    tomtom, _ = client(reply)

    with pytest.raises(NoRouteError):
        tomtom.find_routes(CHICAGO, DENVER, DEPARTURE, 42_000)


def test_service_failure():
    tomtom, _ = client(FakeResponse({}, 500))

    with pytest.raises(RoutingError, match="500"):
        tomtom.search_places("Chicago")


def test_network_error_does_not_leak_the_api_key():
    tomtom, _ = client(requests.ConnectionError("https://api.tomtom.com?key=secret-key"))

    with pytest.raises(RoutingError) as error:
        tomtom.search_places("Chicago")
    assert "secret-key" not in str(error.value)
    assert error.value.__suppress_context__


def test_search_places():
    result = {
        "address": {"freeformAddress": "Chicago, IL"},
        "position": {"lat": 41.88, "lon": -87.63},
    }
    tomtom, session = client(FakeResponse({"results": [result]}))

    assert tomtom.search_places("Chicago / Loop") == [CHICAGO]
    assert session.requests[0][0].endswith("/Chicago%20%2F%20Loop.json")


def test_search_without_matches():
    tomtom, _ = client(FakeResponse({"results": []}))

    assert tomtom.search_places("zzzz") == []
