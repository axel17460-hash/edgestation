"""Checks that an installed EdgeStation updates itself with no click. Run it only on a test machine.

    python scripts/update-test/run.py <folder of the installers> <old version> <new version>
"""

import json
import os
import pathlib
import subprocess
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from edge import edge_shows, powershell, running_version, wait_for

PORT = 8138
folder, old, new = pathlib.Path(sys.argv[1]), sys.argv[2], sys.argv[3]
setup = {v: next(folder.glob(f"*_{v}_*-setup.exe")) for v in (old, new)}
asked = []


class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        asked.append(self.path)
        print(f"    app asks {self.path}", flush=True)
        if self.path == "/latest.json":
            signature = setup[new].with_name(setup[new].name + ".sig").read_text()
            body = json.dumps({"version": new, "platforms": {"windows-x86_64": {
                "url": f"http://127.0.0.1:{PORT}/setup.exe", "signature": signature}}}).encode()
        else:
            body = setup[new].read_bytes()
        self.send_response(200)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *_):
        pass


threading.Thread(
    target=ThreadingHTTPServer(("127.0.0.1", PORT), Handler).serve_forever, daemon=True
).start()

subprocess.run([setup[old], "/S"], check=True)
where = powershell(
    "(Get-ItemProperty HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\* | "
    "Where-Object DisplayName -eq EdgeStation).InstallLocation").strip('"')
print("Installed in", where, flush=True)

data = pathlib.Path(os.environ["APPDATA"], "com.edgestation.dashboard")
data.mkdir(parents=True, exist_ok=True)
settings = data / "settings.json"
settings.write_text(json.dumps({"ambientIntroduced": True, "communityIntroduced": True, "layoutsIntroduced": True}))

subprocess.Popen([os.path.join(where, "edgestation.exe")])
wait_for("first version", lambda: running_version() == old, 60)
print(f"{old} runs", flush=True)
wait_for("new version", lambda: running_version() == new, 240)
wait_for("Edge window of the new version", edge_shows, 60)
print(f"{new} runs, and the Edge shows", flush=True)

time.sleep(20)
if running_version() != new:
    raise SystemExit("The new version closed")
if asked.count("/setup.exe") != 1:
    raise SystemExit(f"The app downloaded the installer {asked.count('/setup.exe')} times")
if asked.count("/latest.json") > 4:
    raise SystemExit(f"The app looked for a release {asked.count('/latest.json')} times in a row")
saved = json.loads(settings.read_text())
if not saved.get("communityIntroduced"):
    raise SystemExit("The update lost the settings")
print("ok: one download, the settings are kept")
