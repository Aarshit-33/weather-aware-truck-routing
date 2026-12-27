"""Picks which hourly forecast value applies to an arrival time.

Open-Meteo reports wind as a reading at the exact hour, but rain and snow as the
total for the hour before. A 1:20 PM arrival therefore uses the 1 PM wind (nearest
reading) and the 2 PM rain and snow (which cover 1-2 PM).
"""

from datetime import datetime, timedelta
from functools import lru_cache

ONE_HOUR = timedelta(hours=1)


@lru_cache  # The heatmap asks for the same hour at every cell.
def wind_hour(eta: datetime) -> datetime:
    """The nearest full hour. Half past rounds up."""
    return _start_of_hour(eta + ONE_HOUR / 2)


@lru_cache
def precipitation_hour(eta: datetime) -> datetime:
    """The end of the hour the truck arrives in."""
    return _start_of_hour(eta) + ONE_HOUR


def _start_of_hour(moment: datetime) -> datetime:
    return moment.replace(minute=0, second=0, microsecond=0)
