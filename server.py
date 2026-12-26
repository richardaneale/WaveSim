"""Local-only WaveSim app and single-job Basilisk bridge."""
import argparse
import audit_volume
import hashlib
import json
import math
import mimetypes
import os
from pathlib import Path
import secrets
import subprocess
import tempfile
import threading
import webbrowser
from http.client import HTTPConnection
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit, parse_qs

ROOT = Path(__file__).resolve().parent
SOURCE = ROOT / "detailed/train.c"
HOME = Path(os.environ["LOCALAPPDATA"]) / "WaveSim"
MSYS = HOME / "msys"
TMP = MSYS / "tmp"
CACHE = HOME / "recordings"
COMPILE = "$BASILISK/qcc -disable-dimensions -O2 train.c -o train -lm"
STATIC = set("""
index.html physics.js comparison.js contour.js study-ui.js detailed/study.js detailed/study-results.js app.js train-ui.js scene.js lab.js swash.js metrics.csv
beach/comparison.svg detailed/index.html detailed/replay.js detailed/view.js
detailed/fine.js detailed/coarse.js detailed/gentle.js detailed/custom.js
detailed/demo.js detailed/demo.json detailed/README.md
""".split())
TOTAL = 601
lock = threading.Lock()
worker = threading.Lock()
active = None


def encode(case):
    def number(v, low, high):
        if type(v) not in (int, float) or not low <= v <= high:
            raise ValueError("Invalid numerical setting or bed elevation.")
        return float(v)

    if not isinstance(case, dict) or case.get("version") != 1 or case.get("duration") != 20:
        raise ValueError("Expected a 20 s WaveSim v1 case.")
    if case.get("mode") != "Regular" or case.get("angle") != 0 or case.get("reef") != 0:
        raise ValueError("Use regular incident waves at 0° and zero lateral relief.")
    if case.get("cells") not in (256, 512, 1024) or case.get("g") != 9.82:
        raise ValueError("Choose 256, 512 or 1024 cells and standard tank gravity.")
    if not isinstance(case.get("bed"), list) or len(case["bed"]) != 401:
        raise ValueError("Expected 401 seabed samples.")
    bed = [number(z, -1, .6) for z in case["bed"]]
    tide = number(case.get("tide"), -.2, .3)
    if tide - bed[0] < .01:
        raise ValueError("Submerge the inlet.")
    settings = [int(case["cells"]), number(case.get("H"), 0, .3),
                number(case.get("T"), .4, 8), tide, number(case.get("phase"), -1e6, 1e6),
                20, 9.82]
    return (" ".join(map(str, settings)) + "\n" + " ".join(map(str, bed)) + "\n").encode()


def build_inputs(audit=False):
    """Fingerprint the same compiler inputs for executable and recording reuse."""
    src = MSYS / "basilisk/src"
    qcc = src / "qcc.exe"
    if not qcc.is_file():
        raise ValueError("Basilisk missing. Follow detailed/README.md to build the local toolchain.")
    files = audit_volume.sources(MSYS, SOURCE) if audit else {"train.c": SOURCE.read_bytes()}
    # Include transitive headers, including those implicitly selected by qcc.
    inputs = {p.relative_to(MSYS).as_posix(): hashlib.sha256(p.read_bytes()).hexdigest()
              for p in (qcc, MSYS / "usr/bin/gcc.exe", *src.rglob("*.h"))}
    inputs.update({name: hashlib.sha256(data).hexdigest() for name, data in files.items()})
    if audit:
        inputs["audit_volume.py"] = hashlib.sha256(Path(audit_volume.__file__).read_bytes()).hexdigest()
    manifest = json.dumps([COMPILE, audit, inputs], sort_keys=True).encode()
    return hashlib.sha256(manifest).hexdigest(), files


def prepare(build=None):
    digest, files = build if build is not None else build_inputs()
    env = dict(os.environ, HOME="/tmp", TMPDIR="/tmp", BASILISK="/basilisk/src")
    env["PATH"] = str(MSYS / "usr/bin") + os.pathsep + env["PATH"]
    exe = TMP / f"train-{digest}.exe"
    if not exe.is_file():
        # Isolate local include files and publish only a successful build.
        with tempfile.TemporaryDirectory(dir=TMP, prefix="wavesim-") as d:
            folder = Path(d)
            for name, data in files.items():
                (folder / name).write_bytes(data)
            subprocess.run([MSYS / "usr/bin/bash.exe", "-ec",
                            f"export PATH=/usr/bin:$BASILISK; cd /tmp/{folder.name}; {COMPILE}"],
                           cwd=folder, env=env, check=True)
            (folder / "train.exe").replace(exe)
    return exe, env


class Job:
    def __init__(self, data, audit=False):
        self.audit = audit
        self.budget = None
        self.id = secrets.token_hex(12)
        self.data = data
        self.frames = []
        self.process = None
        self.done = False
        self.error = None
        self.cancelled = False

    def cancel(self):
        if self.done:
            return
        self.cancelled = True
        if self.process and self.process.poll() is None:
            self.process.terminate()

    def run(self):
        with worker:
            try:
                if not self.cancelled:
                    self.compute()
            except Exception as exc:
                self.error = str(exc)
            finally:
                if self.cancelled:
                    self.error = "Run cancelled."
                self.done = True

    def compute(self):
        CACHE.mkdir(parents=True, exist_ok=True)
        build = build_inputs(self.audit)
        key = hashlib.sha256(build[0].encode() + self.data).hexdigest()
        saved = CACHE / (key + ".jsonl")
        budget_file = CACHE / (key + ".budget-v1.json")
        if saved.exists() and (not self.audit or budget_file.exists()):
            rows = saved.read_bytes().splitlines()
            if len(rows) == TOTAL:
                if self.audit:
                    self.budget = json.loads(budget_file.read_text())
                self.frames = rows
                return
        exe, env = prepare(build)
        if self.cancelled:
            return
        log_path = CACHE / ("study.log" if self.audit else "latest.log")
        with log_path.open("wb") as log, subprocess.Popen(
            [exe], stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=log,
            cwd=TMP, env=env, creationflags=subprocess.CREATE_NO_WINDOW
        ) as proc:
            self.process = proc
            try:
                if self.cancelled:
                    return
                proc.stdin.write(self.data)
                proc.stdin.close()
                frame = []
                phase = None
                cells = int(self.data.split()[0])
                for row in proc.stdout:
                    if self.cancelled:
                        return
                    if row.startswith(b"@"):
                        fields = row.split()
                        phase = [float(fields[1]), *map(int, fields[2:])]
                        if sum(x >> 8 for x in phase[1:]) != cells*cells//8:
                            raise ValueError("Incomplete water fraction field")
                    elif row.startswith(b"#"):
                        if row.startswith(b"# Multigrid") or len(self.frames) == TOTAL:
                            continue
                        if abs(float(row.split()[1]) - len(self.frames) / 30) > .0001:
                            raise ValueError("Solver timestamps out of order.")
                        if phase is None:
                            raise ValueError("Missing water fraction field")
                        self.frames.append(json.dumps([frame,phase], separators=(",", ":"), allow_nan=False).encode())
                        frame = []
                        phase = None
                    elif row.strip():
                        segment = list(map(float, row.split()))
                        if len(segment) != 6 or not all(map(math.isfinite, segment)):
                            raise ValueError("Invalid interface segment.")
                        frame.extend(segment)
                if proc.wait() or len(self.frames) != TOTAL:
                    raise ValueError(f"Incomplete solver output. See %LOCALAPPDATA%/WaveSim/recordings/{log_path.name}.")
            finally:
                if proc.poll() is None:
                    proc.terminate()
        if self.audit:
            self.budget = audit_volume.measure(log_path, TOTAL)
        temp = saved.with_suffix("." + self.id)
        with temp.open("wb") as out:
            for row in self.frames:
                out.write(row + b"\n")
        temp.replace(saved)
        if self.audit:
            temp.write_text(json.dumps(self.budget, allow_nan=False))
            temp.replace(budget_file)


class Handler(BaseHTTPRequestHandler):
    def send(self, status, body, mime="application/json"):
        if not isinstance(body, bytes):
            body = json.dumps(body).encode()
        self.send_response(status)
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Cross-Origin-Resource-Policy", "same-origin")
        self.end_headers()
        self.wfile.write(body)

    def route(self):
        global active
        host = "127.0.0.1:" + str(self.server.server_port)
        if self.headers.get("Host") != host or self.headers.get("Origin") not in (None, "http://" + host):
            return self.send(403, {"error": "Only the local WaveSim app can use this service."})
        url = urlsplit(self.path)
        path = url.path[1:] or "index.html"
        if self.command == "GET" and path in STATIC and (ROOT / path).is_file():
            return self.send(200, (ROOT / path).read_bytes(), mimetypes.guess_type(path)[0] or "text/plain")
        if self.command == "POST" and path == "api/run":
            size = int(self.headers.get("Content-Length", 0))
            if not 0 < size <= 65536 or self.headers.get_content_type() != "application/json":
                return self.send(400, {"error": "Expected a JSON case under 64 KiB."})
            case = json.loads(self.rfile.read(size))
            job = Job(encode(case), audit=case.get("audit") is True)
            with lock:
                if active:
                    active.cancel()
                active = job
                threading.Thread(target=job.run, daemon=True).start()
            return self.send(200, {"id": job.id})
        job = active
        if job and path == "api/run/" + job.id:
            if self.command == "DELETE":
                job.cancel()
                return self.send(200, {"cancelled": True})
            if self.command == "GET":
                start = int(parse_qs(url.query).get("from", ["0"])[0])
                if not 0 <= start <= TOTAL:
                    raise ValueError("Invalid frame offset.")
                finished = job.done
                rows = [json.loads(row) for row in job.frames[start:start+30]]
                done = finished and start + len(rows) >= len(job.frames)
                result = {"done": done, "total": TOTAL, "frames": [r[0] for r in rows],
                          "phase": [r[1] for r in rows]}
                if done and job.audit and not job.error:
                    result["budget"] = job.budget
                if job.error:
                    result["error"] = job.error
                return self.send(200, result)
        self.send(404, {"error": "Recording unavailable or replaced."})

    def do_GET(self):
        try:
            self.route()
        except (ValueError, RecursionError) as exc:
            self.send(400, {"error": str(exc)})
        except ConnectionError:
            pass

    do_POST = do_DELETE = do_GET

    def log_request(self, code="-", size="-"):
        if int(code) >= 400:
            super().log_request(code, size)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--port", type=int, default=8765)
    parser.add_argument("--open", action="store_true")
    args = parser.parse_args()
    if args.open and args.port:
        # A server from an earlier version can serve the new HTML but still
        # reject the study scripts. Leave its session intact during upgrades.
        for port in [args.port, args.port+1]:
            conn = HTTPConnection("127.0.0.1", port, timeout=1)
            try:
                conn.request("GET", "/")
                if b"<title>WaveSim" not in conn.getresponse().read(1024):
                    break
                conn.close()
                conn.request("GET", "/detailed/study.js")
                if conn.getresponse().status == 200:
                    webbrowser.open(f"http://127.0.0.1:{port}/")
                    raise SystemExit(0)
            except OSError:
                args.port = port
                break
            finally:
                conn.close()
    with ThreadingHTTPServer(("127.0.0.1", args.port), Handler) as server:
        url = f"http://127.0.0.1:{server.server_port}/"
        print(f"WaveSim at {url}   Press Ctrl+C to stop.", flush=True)
        if args.open:
            webbrowser.open(url)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
        finally:
            if active:
                active.cancel()
