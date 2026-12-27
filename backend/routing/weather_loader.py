"""Loads forecasts in steps and remembers them.

Open-Meteo's free plan allows 600 places a minute, and a long trip can need more.
Each load gets a limited number of new places, spread evenly along the routes.
Loading the same trip again continues with the places that are still missing.
"""

from collections.abc import Sequence
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone

from django.core.cache import BaseCache

from routing.open_meteo import HourlyForecast, Location, OpenMeteoClient, forecast_params

MAX_NEW_PLACES = 300
FORECAST_CACHE_S = 30 * 60
# Covers the longest trips and the 48-hour heatmap, whatever hour the truck leaves.
WINDOW_DAYS = 5
NEXT_STEP_S = 1


@dataclass(frozen=True)
class WantedWeather:
    """Forecasts that Open-Meteo refused to give us, for the visitor's browser to get."""

    places: Sequence[Location]
    params: dict[str, str]


@dataclass(frozen=True)
class LoadedWeather:
    forecasts: list[HourlyForecast | None]  # Same order as asked. None: not loaded yet.
    loaded_places: int
    total_places: int
    next_load_in_seconds: int | None  # None when everything is loaded.
    wanted: WantedWeather | None


class WeatherLoader:
    def __init__(
        self,
        client: OpenMeteoClient,
        cache: BaseCache,
        browser_cache: BaseCache,
        weather_id: str | None,
    ):
        """With a `weather_id`, forecasts from that visitor's browser fill the gaps."""
        self._client = client
        self._cache = cache
        self._browser_cache = browser_cache
        self._weather_id = weather_id

    def load(self, locations: Sequence[Location], departure: datetime) -> LoadedWeather:
        places = [_nearby_place(location) for location in locations]
        unique = list(dict.fromkeys(places))
        start = departure.astimezone(timezone.utc).replace(
            hour=0, minute=0, second=0, microsecond=0
        )
        end = start + timedelta(days=WINDOW_DAYS)

        known = _read(self._cache, unique, start)
        if self._weather_id:
            gaps = [place for place in unique if place not in known]
            known.update(_read(self._browser_cache, gaps, start, self._weather_id))
        missing = [place for place in unique if place not in known]
        wait = wanted = None
        if missing:
            # The start and the destination come first, because every route needs them.
            missing.sort(key=lambda place: place not in (places[0], places[-1]))
            fetched = self._client.fetch(_next_places(missing, MAX_NEW_PLACES), start, end)
            save_forecasts(self._cache, fetched.forecasts, start)
            known.update(fetched.forecasts)
            if len(known) < len(unique):
                wait = fetched.wait_seconds or NEXT_STEP_S
            if fetched.wait_seconds:
                refused = [place for place in missing if place not in known]
                wanted = WantedWeather(
                    _next_places(refused, MAX_NEW_PLACES), forecast_params(start, end)
                )

        return LoadedWeather(
            [known.get(place) for place in places], len(known), len(unique), wait, wanted
        )


def save_forecasts(
    cache: BaseCache,
    forecasts: dict[Location, HourlyForecast],
    start: datetime,
    weather_id: str = "",
) -> None:
    cache.set_many(
        {_cache_key(place, start, weather_id): value for place, value in forecasts.items()},
        FORECAST_CACHE_S,
    )


def _read(
    cache: BaseCache, places: Sequence[Location], start: datetime, weather_id: str = ""
) -> dict[Location, HourlyForecast]:
    by_key = {_cache_key(place, start, weather_id): place for place in places}
    return {by_key[key]: value for key, value in cache.get_many(by_key).items()}


def _cache_key(place: Location, start: datetime, weather_id: str) -> str:
    lat, lon = place
    return f"forecast:{weather_id}:{start:%Y-%m-%d}:{lat}:{lon}"


def _nearby_place(location: Location) -> Location:
    """Round to 0.1 degrees, so places within a few miles share one forecast."""
    lat, lon = location
    return round(lat, 1), round(lon, 1)


def _next_places(places: Sequence[Location], limit: int) -> Sequence[Location]:
    """Pick the first two places, and the rest at equal steps through the list."""
    if len(places) <= limit:
        return places
    rest = places[2:]
    count = limit - 2
    return [*places[:2], *(rest[i * len(rest) // count] for i in range(count))]
