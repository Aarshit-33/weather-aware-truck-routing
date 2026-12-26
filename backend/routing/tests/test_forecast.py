from datetime import datetime, timezone

import pytest

from routing.forecast import precipitation_hour, wind_hour


def at(hour, minute=0, day=28):
    return datetime(2026, 12, day, hour, minute, tzinfo=timezone.utc)


@pytest.mark.parametrize(
    "eta, wind, precipitation",
    [
        (at(13, 20), at(13), at(14)),
        (at(13, 30), at(14), at(14)),
        (at(13, 45), at(14), at(14)),
        (at(13, 0), at(13), at(14)),
        (at(23, 40), at(0, day=29), at(0, day=29)),
    ],
)
def test_forecast_hours(eta, wind, precipitation):
    assert wind_hour(eta) == wind
    assert precipitation_hour(eta) == precipitation
