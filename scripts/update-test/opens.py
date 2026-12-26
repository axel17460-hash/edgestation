"""Checks that a build of EdgeStation opens and stays open. Run it only on a test machine.

    python scripts/update-test/opens.py <path of edgestation.exe>
"""

import subprocess
import sys
import time

from edge import edge_shows, wait_for

app = subprocess.Popen([sys.argv[1]])
try:
    wait_for("Edge window", edge_shows, 90)
    time.sleep(10)
    if app.poll() is not None or not edge_shows():
        raise SystemExit("EdgeStation closed on its own")
finally:
    app.kill()
print("EdgeStation opens")
