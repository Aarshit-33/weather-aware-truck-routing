from django.urls import path

from routing import views

urlpatterns = [
    path("places/", views.places),
    path("main-route/", views.main_route),
    path("trips/", views.trips),
    path("heatmap/", views.heatmap),
]
