#!/usr/bin/env python3
"""Local static server for Gagamba Kid: Kalye Skyline (Desktop + iPhone/Android LAN PWA)."""
import functools
import http.server
import os
import socket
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
        ".webmanifest": "application/manifest+json; charset=utf-8",
        ".png": "image/png",
        ".wasm": "application/wasm",
    }

    def end_headers(self):
        self.send_header("Cache-Control", "no-store, no-cache, must-revalidate")
        super().end_headers()


class ReusableTCPServer(socketserver.TCPServer):
    allow_reuse_address = True


def get_lan_ip():
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("8.8.8.8", 80))
        ip = s.getsockname()[0]
        s.close()
        return ip
    except Exception:
        return "127.0.0.1"


def main():
    port = 8124
    for arg in sys.argv[1:]:
        if arg.isdigit():
            port = int(arg)
    no_open = "--no-open" in sys.argv
    lan = "--lan" in sys.argv
    host = "0.0.0.0" if lan else "127.0.0.1"
    site_dir = os.path.join(os.path.dirname(os.path.abspath(__file__)), "site")
    handler = functools.partial(StaticHandler, directory=site_dir)
    with ReusableTCPServer((host, port), handler) as httpd:
        url = f"http://127.0.0.1:{port}/"
        print(f"Serving Gagamba Kid: Kalye Skyline at {url}", flush=True)
        if lan:
            print(f"Mobile LAN URL (iPhone / Android): http://{get_lan_ip()}:{port}/", flush=True)
        if not no_open:
            threading.Timer(0.35, lambda: webbrowser.open(url)).start()
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
