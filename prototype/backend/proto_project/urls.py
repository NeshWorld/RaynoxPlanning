"""Routes du prototype. Tout est sous /api/proto/, sauf la sonde /healthz."""
from django.urls import path

from proto import views

urlpatterns = [
    path("healthz", views.healthz),
    path("api/proto/health", views.health),
    path("api/proto/csrf", views.csrf),
    path("api/proto/login", views.login),
    path("api/proto/logout", views.logout),
    path("api/proto/me", views.me),
    path("api/proto/write", views.write),
    path("api/proto/request-info", views.request_info),
    path("api/proto/db-check", views.db_check),
]
