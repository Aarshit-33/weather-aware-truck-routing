from rest_framework.decorators import api_view
from rest_framework.request import Request
from rest_framework.response import Response

from routing import services
from routing.daily_limit import use_credit
from routing.serializers import PlaceSearchSerializer, PlaceSerializer, TripSerializer
from routing.trip_planner import TripRequest


@api_view(["GET"])
def health(request: Request) -> Response:
    """Tells the hosting service and the page that the server is awake. Costs no credits."""
    return Response({"status": "ok"})


@api_view(["GET"])
def places(request: Request) -> Response:
    """Suggest places while the user types: /api/places/?q=chica"""
    search = PlaceSearchSerializer(data=request.query_params)
    search.is_valid(raise_exception=True)

    query = services.normalize_query(search.validated_data["q"])
    use_credit(request, "place searches", query, services.PLACES_CACHE_S)
    found = services.search_places(query)
    return Response(PlaceSerializer(found, many=True).data)


@api_view(["POST"])
def main_route(request: Request) -> Response:
    """The main route without weather, to show while the full comparison is loading."""
    return Response(services.preview_trip(_read_trip(request)))


@api_view(["POST"])
def trips(request: Request) -> Response:
    """Compare 3 routes for a trip and recommend the safest one."""
    return Response(services.analyze_trip(_read_trip(request)))


@api_view(["POST"])
def heatmap(request: Request) -> Response:
    """Weather risk around the routes for every hour of the slider. Takes the same input as a trip."""
    return Response(services.analyze_heatmap(_read_trip(request)))


def _read_trip(request: Request) -> TripRequest:
    trip = TripSerializer(data=request.data)
    trip.is_valid(raise_exception=True)
    trip_request = trip.to_trip_request()
    use_credit(request, "trip searches", repr(trip_request), services.ROUTES_CACHE_S)
    return trip_request
