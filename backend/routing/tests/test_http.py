"""Uses a real local server, because retries happen deep inside the requests library."""

import threading
from http.server import BaseHTTPRequestHandler, HTTPServer

import pytest

from routing.http import session_with_retries


@pytest.fixture
def busy_server():
    """Answers every request with `server.status` and asks to come back in an hour."""

    class Handler(BaseHTTPRequestHandler):
        def do_GET(self):
            self.server.requests += 1
            self.send_response(self.server.status)
            self.send_header("Retry-After", "3600")
            self.send_header("Content-Length", "0")
            self.end_headers()

        def log_message(self, *args):
            pass

    server = HTTPServer(("127.0.0.1", 0), Handler)
    server.requests = 0
    threading.Thread(target=server.serve_forever, daemon=True).start()
    yield server
    server.shutdown()
    server.server_close()


@pytest.mark.parametrize("status, requests", [(429, 1), (503, 3)])
def test_never_waits_as_long_as_a_busy_service_asks(busy_server, status, requests):
    busy_server.status = status
    session = session_with_retries(retry_on=(502, 503))
    session.mount("http://", session.get_adapter("https://"))

    answer = session.get(f"http://127.0.0.1:{busy_server.server_port}", timeout=5)

    assert answer.status_code == status
    assert busy_server.requests == requests
