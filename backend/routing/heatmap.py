"""Weather risk in a band around the routes, for every hour from 0 to 48 or more.

Checkpoints show the weather where the truck is. The heatmap shows the whole area
at one moment, which the driver picks with the slider. Hour 0 is the departure.
For trips over 48 hours, the slider goes on until the last truck arrives.
"""

import math
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import datetime, timedelta

from routing.checkpoints import SECONDS_PER_HOUR, build_checkpoints
from routing.geo import distance_miles
from routing.open_meteo import Location
from routing.risk import RiskAssessment, assess_risk
from routing.trip_planner import Route, TripRequest
from routing.weather_loader import LoadedWeather, WeatherLoader

SHORTEST_SLIDER_HOURS = 48
LONGEST_SLIDER_HOURS = 96  # The forecasts we load always cover this much.
BAND_MILES = 50  # To each side of a route.
MAX_CELLS = 300
MILES_PER_LAT_DEG = 69.0

# Cell sizes are whole tenths of a degree, so every cell is a place in the forecast cache.
SMALLEST_CELL_TENTHS = 4  # About 27 miles.


@dataclass(frozen=True)
class Grid:
    cells: list[Location]  # Cell centers.
    lat_step: float
    lon_step: float


@dataclass(frozen=True)
class Heatmap:
    grid: Grid
    hours: list[list[RiskAssessment | None]]  # hours[hour][cell]. None: not loaded yet.
    weather: LoadedWeather


def build_heatmap(trip: TripRequest, routes: Sequence[Route], loader: WeatherLoader) -> Heatmap:
    grid = build_grid(_road_samples(routes, trip.departure))
    weather = loader.load(grid.cells, trip.departure)

    hours = []
    for hour in range(slider_hours(routes) + 1):
        moment = trip.departure + timedelta(hours=hour)
        hours.append(
            [
                assess_risk(forecast.weather_at(moment), trip.load_lb) if forecast else None
                for forecast in weather.forecasts
            ]
        )
    return Heatmap(grid, hours, weather)


def slider_hours(routes: Sequence[Route]) -> int:
    """The last hour of the slider."""
    slowest = max(route.points[-1].drive_seconds for route in routes)
    arrival = math.ceil(slowest / SECONDS_PER_HOUR)
    return min(max(arrival, SHORTEST_SLIDER_HOURS), LONGEST_SLIDER_HOURS)


def build_grid(road: Sequence[Location]) -> Grid:
    """Cover the band around the road with cells, using bigger cells for longer trips."""
    # Degrees of longitude get narrower toward the poles, so cells need more of them.
    middle_lat = (min(lat for lat, _ in road) + max(lat for lat, _ in road)) / 2
    shrink = math.cos(math.radians(middle_lat))

    lat_tenths = SMALLEST_CELL_TENTHS
    while True:
        lon_tenths = round(lat_tenths / shrink)
        cells = _cells_near_road(road, lat_tenths, lon_tenths)
        if len(cells) <= MAX_CELLS:
            return Grid(cells, lat_tenths / 10, lon_tenths / 10)
        lat_tenths += 1


def _cells_near_road(road: Sequence[Location], lat_tenths: int, lon_tenths: int) -> list[Location]:
    # Big cells need a wider band, or the road could pass between two centers.
    reach = max(BAND_MILES, 0.75 * lat_tenths / 10 * MILES_PER_LAT_DEG)
    cells: set[Location] = set()
    for lat, lon in road:
        lat_reach = reach / MILES_PER_LAT_DEG
        lon_reach = lat_reach / math.cos(math.radians(lat))
        for row in _steps(lat - lat_reach, lat + lat_reach, lat_tenths):
            for column in _steps(lon - lon_reach, lon + lon_reach, lon_tenths):
                cell = (row * lat_tenths / 10, column * lon_tenths / 10)
                if cell not in cells and distance_miles(cell, (lat, lon)) <= reach:
                    cells.add(cell)
    return sorted(cells)


def _steps(low: float, high: float, tenths: int) -> range:
    """The grid lines between two values, as whole step numbers."""
    return range(math.ceil(low * 10 / tenths), math.floor(high * 10 / tenths) + 1)


def _road_samples(routes: Sequence[Route], departure: datetime) -> list[Location]:
    """A place every 10 miles along all routes."""
    return [
        (checkpoint.lat, checkpoint.lon)
        for route in routes
        for checkpoint in build_checkpoints(route.points, 10, departure)
    ]
