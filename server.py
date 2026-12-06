import http.server
import json
import os
import socketserver
from pathlib import Path

PORT = int(os.environ.get("PORT", "8090"))
ROOT = Path(__file__).resolve().parent


def read_env_key() -> str:
    """Reads GOOGLE_MAPS_API_KEY from environment or local .env file without exposing secrets in code."""
    env_val = os.environ.get("GOOGLE_MAPS_API_KEY", "").strip()
    if env_val:
        return env_val
    env_file = ROOT / ".env"
    if env_file.is_file():
        for line in env_file.read_text(encoding="utf-8").splitlines():
            stripped = line.strip()
            if not stripped or stripped.startswith("#") or "=" not in stripped:
                continue
            k, v = stripped.split("=", 1)
            if k.strip() == "GOOGLE_MAPS_API_KEY":
                return v.strip().strip('"').strip("'")
    return ""


class AquaGridHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def do_GET(self):
        if self.path.split("?")[0] == "/api/maps-config":
            api_key = read_env_key()
            payload = {
                "configured": bool(api_key),
                "apiKey": api_key if api_key else None,
                "source": "environment" if api_key else "none",
            }
            body = json.dumps(payload).encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Cache-Control", "no-store")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        super().do_GET()

    def end_headers(self):
        self.send_header("X-Content-Type-Options", "nosniff")
        super().end_headers()


class ReusableTCPServer(http.server.ThreadingHTTPServer):
    allow_reuse_address = True


if __name__ == "__main__":
    with ReusableTCPServer(("127.0.0.1", PORT), AquaGridHandler) as httpd:
        print(f"AquaGrid server listening at http://127.0.0.1:{PORT}")
        httpd.serve_forever()
