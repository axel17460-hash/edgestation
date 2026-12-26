"""What the update scripts share: the windows and the programs of EdgeStation on Windows."""

import ctypes as c
import subprocess
import time
from ctypes import wintypes as w

user32 = c.WinDLL("user32")
ENUM = c.WINFUNCTYPE(w.BOOL, w.HWND, w.LPARAM)
user32.EnumWindows.argtypes = [ENUM, w.LPARAM]
user32.GetWindowTextW.argtypes = [w.HWND, w.LPWSTR, c.c_int]
user32.IsWindowVisible.argtypes = [w.HWND]


def edge_shows():
    """True if the page of the Edge runs, because only the page makes the window visible."""
    found = []

    def each(hwnd, _):
        title = c.create_unicode_buffer(64)
        user32.GetWindowTextW(hwnd, title, 64)
        if title.value == "EdgeStation" and user32.IsWindowVisible(hwnd):
            found.append(hwnd)
        return True

    user32.EnumWindows(ENUM(each), 0)
    return bool(found)


def powershell(command):
    done = subprocess.run(["powershell", "-NoProfile", "-Command", command],
                          capture_output=True, text=True)
    return done.stdout.strip()


def running_version():
    """The version of the EdgeStation that runs, or an empty string."""
    return powershell("(Get-Process edgestation -ErrorAction SilentlyContinue | "
                      "Select-Object -First 1).MainModule.FileVersionInfo.ProductVersion")


def wait_for(what, get, seconds):
    end = time.time() + seconds
    while time.time() < end:
        if found := get():
            return found
        time.sleep(1)
    raise SystemExit(f"No {what} after {seconds} s")
