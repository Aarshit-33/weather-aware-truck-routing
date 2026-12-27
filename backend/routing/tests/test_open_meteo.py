from datetime import datetime, timedelta, timezone

import pytest
import requests

from routing.open_meteo import OpenMeteoClient, WeatherError
from routing.risk import RiskLevel, Weather, assess_risk

NOON = datetime(2026, 12, 28, 12, 0, tzinfo=timezone.utc)
CHICAGO = (41.88, -87.63)
DENVER = (39.74, -104.99)


def hourly(
    wind=(10, 20, 30), gusts=(15, 25, 35), rain=(0, 0, 0), showers=(0, 0, 0), snow=(0, 0, 0)
):
    return {
        "hourly": {
            "time": [int((NOON + timedelta(hours=i)).timestamp()) for i in range(len(wind))],
            "wind_speed_10m": list(wind),
            "wind_gusts_10m": list(gusts),
            "rain": list(rain),
            "showers": list(showers),
            "snowfall": list(snow),
        }
    }


class FakeResponse:
    def __init__(self, data, status_code=200, headers=None):
        self.data = data
        self.status_code = status_code
        self.headers = headers or {}

    def json(self):
        return self.data


class FakeSession:
    """Gives each place a wind equal to its latitude, so mix-ups are easy to see."""

    def __init__(self, reply=None):
        self.reply = reply
        self.requests = []

    def get(self, url, params, timeout):
        self.requests.append(params)
        if isinstance(self.reply, Exception):
            raise self.reply
        if self.reply:
            return self.reply
        latitudes = [float(lat) for lat in params["latitude"].split(",")]
        places = [hourly(wind=(lat, lat, lat)) for lat in latitudes]
        return FakeResponse(places if len(places) > 1 else places[0])


def fetch(places, session=None):
    return OpenMeteoClient(session or FakeSession()).fetch(places, NOON, NOON + timedelta(hours=2))


def forecast(**values):
    return fetch([CHICAGO], FakeSession(FakeResponse(hourly(**values)))).forecasts[CHICAGO]


def test_each_condition_uses_the_right_hour():
    result = forecast(wind=(10, 20, 30), rain=(0.1, 0.2, 0.3), snow=(1, 2, 3), gusts=(40, 50, 60))
    eta = NOON + timedelta(minutes=20)

    assert result.weather_at(eta) == Weather(wind_mph=10, rain_in_per_hr=0.2, snow_in_per_hr=2)
    assert result.gusts_at(eta) == 50


def test_showers_are_added_to_rain():
    result = forecast(rain=(0, 0.2, 0), showers=(0, 0.4, 0)).weather_at(NOON)

    assert result.rain_in_per_hr == pytest.approx(0.6)
    assert assess_risk(result, 10_000).rain == RiskLevel.SEVERE


@pytest.mark.parametrize(
    "missing",
    [{"wind": (None,) * 3}, {"rain": (None,) * 3}, {"showers": (None,) * 3}, {"snow": (None,) * 3}],
)
def test_missing_values_make_the_risk_unknown(missing):
    assert assess_risk(forecast(**missing).weather_at(NOON), 10_000).overall is None


@pytest.mark.parametrize("hours", [-2, 5])
def test_times_outside_the_forecast_have_no_values(hours):
    result = forecast().weather_at(NOON + timedelta(hours=hours))

    assert result == Weather(None, None, None)


def test_each_place_gets_its_own_forecast():
    result = fetch([DENVER, CHICAGO])

    assert result.forecasts[DENVER].wind_mph[0] == 39.74
    assert result.forecasts[CHICAGO].wind_mph[0] == 41.88
    assert result.wait_seconds is None


def test_many_places_are_split_into_batches():
    session = FakeSession()
    places = [(25 + i / 10, -100.0) for i in range(250)]
    forecasts = fetch(places, session).forecasts

    assert sorted(len(r["latitude"].split(",")) for r in session.requests) == [50, 100, 100]
    assert [forecasts[place].wind_mph[0] for place in places] == [lat for lat, _ in places]


def test_request_uses_utc_hours_and_us_units():
    session = FakeSession()
    chicago_time = timezone(timedelta(hours=-6))
    start = datetime(2026, 12, 28, 8, 0, tzinfo=chicago_time)
    OpenMeteoClient(session).fetch([CHICAGO], start, start + timedelta(hours=5))

    assert session.requests[0]["start_hour"] == "2026-12-28T14:00"
    assert session.requests[0]["end_hour"] == "2026-12-28T19:00"
    assert session.requests[0]["wind_speed_unit"] == "mph"
    assert session.requests[0]["precipitation_unit"] == "inch"


@pytest.mark.parametrize("headers, wait", [({"Retry-After": "30"}, 30), ({}, 60)])
def test_reaching_the_limit_is_not_an_error(headers, wait):
    result = fetch([CHICAGO], FakeSession(FakeResponse({}, 429, headers)))

    assert result.forecasts == {}
    assert result.wait_seconds == wait


@pytest.mark.parametrize(
    "reply",
    [
        requests.ConnectionError(),
        FakeResponse({}, 500),
        FakeResponse([hourly(), hourly()]),  # Two answers for one place.
    ],
)
def test_service_failures(reply):
    with pytest.raises(WeatherError):
        fetch([CHICAGO], FakeSession(reply))


def test_request_stops_at_the_end_of_the_forecast():
    session = FakeSession()
    now = datetime.now(timezone.utc)
    OpenMeteoClient(session).fetch([CHICAGO], now, now + timedelta(days=30))

    last_day = (now + timedelta(days=15)).strftime("%Y-%m-%d")
    assert session.requests[0]["end_hour"] == f"{last_day}T23:00"
