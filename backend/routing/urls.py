from django.urls import path

from routing import views

urlpatterns = [
    path("health/", views.health),
    path("places/", views.places),
    path("main-route/", views.main_route),
    path("trips/", views.trips),
    path("heatmap/", views.heatmap),
    path("weather/", views.browser_weather),
]
