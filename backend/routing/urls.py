from django.urls import path

from routing import views

urlpatterns = [
    path("places/", views.places),
    path("trips/", views.trips),
    path("heatmap/", views.heatmap),
]
