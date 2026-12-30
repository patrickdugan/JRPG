#!/usr/bin/env python3
"""Local static server for Gagamba Kid: Kalye Skyline (PS2 Web-Swinging Homage)."""
import functools
import http.server
import os
import socketserver
import sys
import threading
import webbrowser


class StaticHandler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {
        **http.server.SimpleHTTPRequestHandler.extensions_map,
        ".js": "application/javascript; charset=utf-8",
        ".mjs": "application/javascript; charset=utf-8",
        ".css": "text/css; charset=utf-8",
        ".html": "text/html; charset=utf-8",
        ".svg": "image/svg+xml",
        ".json": "application/json; charset=utf-8",
    }

    def end_headers(self):
        self.send_header("Cache-Control", "no-store, no-cache, must-revalidate")
        super().end_headers()


class ReusableTCPServer(socketserver.TCPServer):
    allow_reuse_address = True


def main():
    port = 8124
    for arg in sys.argv[1:]:
        if arg.isdigit():
            port = int(arg)
    no_open = "--no-open" in sys.argv
    site_dir = os.path.join(os.path.dirname(os.path.abspath(__file__)), "site")
    handler = functools.partial(StaticHandler, directory=site_dir)
    with ReusableTCPServer(("127.0.0.1", port), handler) as httpd:
        url = f"http://127.0.0.1:{port}/"
        print(f"Serving Gagamba Kid: Kalye Skyline at {url}", flush=True)
        if not no_open:
            threading.Timer(0.35, lambda: webbrowser.open(url)).start()
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
