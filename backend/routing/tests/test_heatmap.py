import math

import pytest

from routing.geo import distance_miles
from routing.heatmap import BAND_MILES, MAX_CELLS, build_grid, slider_hours
from routing.tests.conftest import CHICAGO, local_time, straight_route
from routing.trip_planner import Route

NEBRASKA_ROAD = [(41.0, -100 + i * 0.2) for i in range(20)]
COAST_TO_COAST = [
    (lat + math.sin(i / 20), -118 + i * 0.2) for lat in (34, 38, 42) for i in range(220)
]


def nearest(place, others):
    return min(distance_miles(place, other) for other in others)


def test_grid_covers_the_band_and_nothing_beyond_it():
    grid = build_grid(NEBRASKA_ROAD)

    assert (grid.lat_step, grid.lon_step) == (0.4, 0.5)
    assert all(nearest(cell, NEBRASKA_ROAD) <= BAND_MILES for cell in grid.cells)
    assert min(lat for lat, _ in grid.cells) < 40.5
    assert max(lat for lat, _ in grid.cells) > 41.5


@pytest.mark.parametrize("road", [NEBRASKA_ROAD, COAST_TO_COAST])
def test_every_part_of_the_road_is_near_a_cell(road):
    grid = build_grid(road)
    half_a_cell = math.hypot(grid.lat_step, grid.lat_step) / 2 * 69 * 1.1

    assert all(nearest(place, grid.cells) <= half_a_cell for place in road)


def test_long_trips_use_bigger_cells_to_stay_within_the_limit():
    grid = build_grid(COAST_TO_COAST)

    assert len(grid.cells) <= MAX_CELLS
    assert grid.lat_step > 0.4


def test_cells_match_places_in_the_forecast_cache():
    cells = build_grid(COAST_TO_COAST).cells

    assert cells == [(round(lat, 1), round(lon, 1)) for lat, lon in cells]
    assert len(cells) == len(set(cells))


def test_heatmap_has_every_hour_for_every_cell(post):
    response = post("/api/heatmap/")
    heatmap = response.json()

    assert response.status_code == 200
    assert heatmap["weather"]["complete"] is True
    assert set(heatmap["layers"]) == {"overall", "wind", "rain", "snow"}
    for layer in heatmap["layers"].values():
        assert len(layer) == 49  # Hours 0 to 48.
        assert all(len(hour) == len(heatmap["cells"]) for hour in layer)


def test_heatmap_uses_the_load_rules(post, open_meteo):
    open_meteo.wind_mph = 38

    heavy = post("/api/heatmap/", load_lb=42_000).json()["layers"]
    light = post("/api/heatmap/", load_lb=40_000).json()["layers"]

    assert (heavy["overall"][0][0], light["overall"][0][0]) == (3, 2)
    assert heavy["rain"][0][0] == 0


def test_cells_without_weather_are_empty_not_low(post, open_meteo):
    open_meteo.busy = True
    heatmap = post("/api/heatmap/").json()

    assert heatmap["weather"]["next_load_in_seconds"] == 30
    assert set(heatmap["layers"]["overall"][0]) == {None}


def test_heatmap_reuses_the_routes_of_the_trip(post, tomtom):
    departure = local_time(days=1)
    post(departure=departure)
    post("/api/heatmap/", departure=departure)

    assert len(tomtom.calls) == 1


def test_heatmap_input_is_checked_too(post, tomtom):
    response = post("/api/heatmap/", destination=CHICAGO)

    assert response.status_code == 400
    assert tomtom.calls == []


@pytest.mark.parametrize(
    ("trip_hours", "expected"),
    [((15, 18), 48), ((47, 48), 48), ((75, 84.2), 85), ((90, 130), 96)],
)
def test_slider_grows_until_the_slowest_truck_arrives(trip_hours, expected):
    points = [straight_route(hours, bend=0) for hours in trip_hours]
    assert slider_hours([Route(each, each, has_ferry=False) for each in points]) == expected


def test_long_trip_has_weather_for_the_whole_slider(post, tomtom):
    tomtom.hours = (75, 80, 95.5)
    # Late in the evening, when the least of the first day is left.
    departure = local_time(days=1)[:11] + "23:30"

    assert post(departure=departure).json()["slider_hours"] == 96
    layer = post("/api/heatmap/", departure=departure).json()["layers"]["overall"]
    assert len(layer) == 97
    assert None not in layer[96]
