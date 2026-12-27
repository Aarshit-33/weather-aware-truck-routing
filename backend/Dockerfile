FROM python:3.13-slim

ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1
WORKDIR /app

# Installed before the code is copied, so that a code change does not install them again.
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .
RUN useradd --system app
USER app

# One process, because the cache and the used credits live in its memory.
# The threads let it answer others while one visitor waits for a long trip.
CMD exec gunicorn config.wsgi --bind 0.0.0.0:${PORT:-8000} --workers 1 --threads 8 --timeout 120 \
    --no-control-socket
