"""Entry point for the production web server."""

import os

from django.core.wsgi import get_wsgi_application

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")
application = get_wsgi_application()

# The time zone library takes seconds to load, so do it before the first visitor arrives.
from routing.geo import local_timezone  # noqa: E402

local_timezone(0, 0)
