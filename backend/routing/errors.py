from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import exception_handler as default_handler

from routing.open_meteo import WeatherError
from routing.tomtom import NoRouteError, RoutingError


def exception_handler(error: Exception, context: dict) -> Response | None:
    """Turn a failure of an outside API into a clear answer instead of a crash."""
    if isinstance(error, NoRouteError):
        return Response({"detail": str(error)}, status=status.HTTP_422_UNPROCESSABLE_ENTITY)
    if isinstance(error, (RoutingError, WeatherError)):
        return Response({"detail": str(error)}, status=status.HTTP_502_BAD_GATEWAY)
    return default_handler(error, context)
