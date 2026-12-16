"""Local server with caching disabled and the production security headers (CSP etc.).

Usage:
    python tools/serve.py [port]            # serve the source tree
    python tools/serve.py [port] --dist     # serve the built dist/ folder
"""
import http.server
import os
import sys

CSP = ("default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; "
       "font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'none'; frame-ancestors 'none'")


class Handler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Security-Policy", CSP)
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        super().end_headers()

    def do_POST(self):
        # Stand-in for the Plausible endpoint proxied by Caddy in production: prints the event.
        if self.path != "/api/event":
            self.send_error(404)
            return
        body = self.rfile.read(int(self.headers.get("Content-Length") or 0))
        print("[event]", body.decode("utf-8", "replace"), flush=True)
        self.send_response(202)
        self.send_header("Content-Length", "0")
        self.end_headers()


if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    port = int(args[0]) if args else 8765
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    os.chdir(os.path.join(root, "dist") if "--dist" in sys.argv else root)
    Handler.extensions_map[".js"] = "text/javascript"
    print(f"Serving {os.getcwd()} on http://127.0.0.1:{port}")
    http.server.ThreadingHTTPServer(("127.0.0.1", port), Handler).serve_forever()
