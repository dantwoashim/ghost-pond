"""Loopback SWMM runner for the Ghost Pond storm lab."""
import json
import sys
import webbrowser
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Lock
from time import perf_counter
from urllib.parse import unquote

from hydraulics import generate

ROOT = Path(__file__).resolve().parent
SOLVER_LOCK = Lock()
WARNINGS = (.7, 1, 1.3)       # rain warning 30% low, exact, 30% high
LATERALS = (0, .45, .6)       # 0 = sites drain straight into the junction


class LocalServer(ThreadingHTTPServer):
    allow_reuse_address = False


class Lab(SimpleHTTPRequestHandler):
    def hidden(self):
        # Serve the demo, not the environment: no dot-folders, caches or source of the server itself.
        parts = unquote(self.path.split("?", 1)[0].split("#", 1)[0]).replace("\\", "/").split("/")
        return any(p.startswith(".") or p == "__pycache__" for p in parts) or parts[-1].endswith((".py", ".cmd"))

    def do_GET(self):
        return self.send_error(404) if self.hidden() else super().do_GET()

    def do_HEAD(self):
        return self.send_error(404) if self.hidden() else super().do_HEAD()

    def reply(self, status, payload):
        data = json.dumps(payload, separators=(",", ":"), allow_nan=False).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_POST(self):
        if self.path != "/api/run":
            return self.send_error(404)
        try:
            size = int(self.headers.get("Content-Length", "0"))
            if not 0 < size <= 512 or self.headers.get_content_type() != "application/json":
                raise ValueError
            inputs = json.loads(self.rfile.read(size))
            required, optional = {"storm","fill","river"}, {"warning","laterals"}
            if not isinstance(inputs, dict) or not required <= set(inputs) <= required | optional:
                raise ValueError
            storm, fill, river = (inputs[k] for k in ("storm","fill","river"))
            # The stress tests: how wrong the rain warning is, and whether each site has its own pipe to the junction.
            warning, laterals = inputs.get("warning", 1), inputs.get("laterals", 0)
            if (type(storm) is not str or storm not in generate.STORMS or
                    type(fill) is not int or not 20 <= fill <= 80 or
                    type(river) is not int or not -20 <= river <= 20 or
                    type(warning) not in (int, float) or warning not in WARNINGS or
                    type(laterals) not in (int, float) or laterals not in LATERALS):
                raise ValueError
        except (ValueError, UnicodeError):
            return self.reply(400, {"error": "Choose a supported storm, 20–80% fill, a −20 to +20 minute river shift, "
                                             "a warning of 30% low, exact or 30% high, and direct, 0.45 m or 0.60 m drain links."})
        try:
            with SOLVER_LOCK, TemporaryDirectory() as tmp:
                start = perf_counter()
                cases = generate.experiment(storm, fill, river, Path(tmp), warning=warning, laterals=laterals or None)
                elapsed = round((perf_counter() - start) * 1000)
        except Exception as error:
            self.log_error("SWMM run failed: %s", error)
            message = ("SWMM rejected this run because its water balance was off by more than 2%. Try another setting."
                       if "continuity" in str(error) else "SWMM could not validate this run.")
            return self.reply(500, {"error": message})
        self.reply(200, dict(inputs=inputs, cases=cases, source="live", computeMs=elapsed,
                             version=generate.swmm.swmm_get_version(), tieM3=generate.TIE_M3,
                             withinTieBand=abs(round(cases["N"]["flood"] - cases["I"]["flood"], 4)) <= generate.TIE_M3))


if __name__ == "__main__":
    with LocalServer(("127.0.0.1",8765), partial(Lab, directory=str(ROOT))) as server:
        print("Ghost Pond: http://127.0.0.1:8765/index.html", flush=True)
        if "--open" in sys.argv:
            webbrowser.open("http://127.0.0.1:8765/index.html")
        server.serve_forever()

