"""Application WSGI, lancée par Gunicorn (voir render.yaml)."""
import os

from django.core.wsgi import get_wsgi_application

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "proto_project.settings")

application = get_wsgi_application()
