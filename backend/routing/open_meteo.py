"""Gets hourly forecasts from Open-Meteo.

Everything Open-Meteo-specific stays in this file. The rest of the app only sees
`HourlyForecast`.
"""

from collections.abc import Sequence
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone

import requests

from routing.forecast import precipitation_hour, wind_hour
from routing.http import TOO_MANY_REQUESTS, session_with_retries
from routing.risk import Weather

FORECAST_URL = "https://api.open-meteo.com/v1/forecast"
TIMEOUT_S = 30
PLACES_PER_REQUEST = 100
PARALLEL_REQUESTS = 4
FORECAST_DAYS = 16  # Including today.
DEFAULT_BUSY_WAIT_S = 60  # The strictest limit is per minute.

Location = tuple[float, float]  # (latitude, longitude)
Series = list[float | None]


class WeatherError(Exception):
    """Open-Meteo could not answer. The message is safe to show to the user."""


class _BusyError(Exception):
    """The free limit is used up for now."""

    def __init__(self, wait_seconds: int):
        self.wait_seconds = wait_seconds


@dataclass(frozen=True)
class HourlyForecast:
    """Forecast for one place. Each list has one value per hour, from `first_hour` on."""

    first_hour: datetime  # UTC
    wind_mph: Series
    gusts_mph: Series
    rain_in: Series
    snow_in: Series

    def weather_at(self, eta: datetime) -> Weather:
        """The weather a truck meets when it arrives at `eta`."""
        return Weather(
            wind_mph=self._value(self.wind_mph, wind_hour(eta)),
            rain_in_per_hr=self._value(self.rain_in, precipitation_hour(eta)),
            snow_in_per_hr=self._value(self.snow_in, precipitation_hour(eta)),
        )

    def gusts_at(self, eta: datetime) -> float | None:
        """Strongest gust in the hour of arrival. For information only, not for risk."""
        return self._value(self.gusts_mph, precipitation_hour(eta))

    def _value(self, series: Series, hour: datetime) -> float | None:
        index = (hour - self.first_hour) // timedelta(hours=1)
        return series[index] if 0 <= index < len(series) else None


@dataclass(frozen=True)
class FetchResult:
    forecasts: dict[Location, HourlyForecast]
    wait_seconds: int | None  # Set when the limit was reached and some places are missing.


class OpenMeteoClient:
    def __init__(self, session: requests.Session | None = None):
        # A busy answer (429) is not retried here: that would block the user's request.
        self._session = session or session_with_retries(retry_on=(502, 503))

    def fetch(self, places: Sequence[Location], start: datetime, end: datetime) -> FetchResult:
        """Get the forecasts from `start` to `end` for as many places as the limit allows."""
        batches = [
            places[i : i + PLACES_PER_REQUEST] for i in range(0, len(places), PLACES_PER_REQUEST)
        ]
        forecasts: dict[Location, HourlyForecast] = {}
        waits = []
        with ThreadPoolExecutor(PARALLEL_REQUESTS) as pool:
            replies = [pool.submit(self._get_batch, batch, start, end) for batch in batches]
            for batch, reply in zip(batches, replies, strict=True):
                try:
                    forecasts.update(zip(batch, reply.result(), strict=True))
                except _BusyError as busy:
                    waits.append(busy.wait_seconds)
        return FetchResult(forecasts, max(waits, default=None))

    def _get_batch(
        self, places: Sequence[Location], start: datetime, end: datetime
    ) -> list[HourlyForecast]:
        params = {
            "latitude": ",".join(str(lat) for lat, _ in places),
            "longitude": ",".join(str(lon) for _, lon in places),
            **forecast_params(start, end),
        }
        try:
            response = self._session.get(FORECAST_URL, params=params, timeout=TIMEOUT_S)
        except requests.RequestException:
            raise WeatherError("The weather service is not reachable. Try again.") from None
        if response.status_code == TOO_MANY_REQUESTS:
            raise _BusyError(_wait_seconds(response))
        if response.status_code != 200:
            raise WeatherError(f"The weather service failed (error {response.status_code}).")

        data = response.json()
        answers = data if isinstance(data, list) else [data]  # One place comes without a list.
        if len(answers) != len(places):
            raise WeatherError("The weather service returned an incomplete answer.")
        first_hour = datetime.fromtimestamp(answers[0]["hourly"]["time"][0], timezone.utc)
        return [parse_forecast(answer["hourly"], first_hour) for answer in answers]


def forecast_params(start: datetime, end: datetime) -> dict[str, str]:
    """What to ask Open-Meteo for, apart from the places."""
    return {
        "hourly": "wind_speed_10m,wind_gusts_10m,rain,showers,snowfall",
        "wind_speed_unit": "mph",
        "precipitation_unit": "inch",
        "timeformat": "unixtime",
        "start_hour": _api_hour(start),
        # Hours past the end of the forecast are left out and become Unknown.
        "end_hour": _api_hour(min(end, _last_forecast_hour())),
    }


def _wait_seconds(response: requests.Response) -> int:
    wait = response.headers.get("Retry-After", "")
    return max(int(wait), 1) if wait.isdigit() else DEFAULT_BUSY_WAIT_S


def _last_forecast_hour() -> datetime:
    today = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
    return today + timedelta(days=FORECAST_DAYS, hours=-1)


def _api_hour(moment: datetime) -> str:
    return moment.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:00")


def parse_forecast(hourly: dict, first_hour: datetime) -> HourlyForecast:
    return HourlyForecast(
        first_hour=first_hour,
        wind_mph=hourly["wind_speed_10m"],
        gusts_mph=hourly["wind_gusts_10m"],
        rain_in=[_total(*pair) for pair in zip(hourly["rain"], hourly["showers"], strict=True)],
        snow_in=hourly["snowfall"],
    )


def _total(rain: float | None, showers: float | None) -> float | None:
    """Open-Meteo reports steady rain and thunderstorm showers separately."""
    if rain is None or showers is None:
        return None
    return rain + showers
