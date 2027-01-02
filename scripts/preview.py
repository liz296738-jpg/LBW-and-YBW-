"""Static V3.0 preview. No AI bridge, credentials, or outside connections."""
import argparse
import threading
import webbrowser
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

DIST = Path(__file__).resolve().parent.parent / "dist"


class LocalPreviewServer(ThreadingHTTPServer):
    # Several browsers may request the module graph simultaneously.
    request_queue_size = 128


class Preview(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, ".mjs": "text/javascript", ".js": "text/javascript"}

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(DIST), **kwargs)

    def list_directory(self, path):
        self.send_error(404)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        super().end_headers()

    def log_message(self, *args):
        pass


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--no-browser", action="store_true")
    cli.add_argument("--port", type=int, default=8304)
    args = cli.parse_args()
    if not (DIST / "index.html").is_file():
        raise SystemExit("Please extract the complete ZIP before previewing.")
    try:
        server = LocalPreviewServer(("127.0.0.1", args.port), Preview)
    except OSError:
        # Use an available loopback port if a different preview is still running.
        server = LocalPreviewServer(("127.0.0.1", 0), Preview)
    with server:
        url = f"http://127.0.0.1:{server.server_port}/"
        print("Mechanics Virtual Lab V3.0 alpha3  " + url, flush=True)
        print("Local test preview only. Close this window or press Ctrl+C to stop.", flush=True)
        if not args.no_browser:
            threading.Timer(0.35, lambda: webbrowser.open(url)).start()
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
