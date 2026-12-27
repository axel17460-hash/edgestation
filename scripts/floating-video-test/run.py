"""Checks on a real Windows desktop that the floating video of a browser comes to the Edge.

It starts EdgeStation with the Floating video widget in a contextual area, then opens
picture-in-picture in real browsers, and looks where their windows are. Run it only on a test
machine, because it replaces the settings of EdgeStation.

    python scripts/floating-video-test/run.py <path of edgestation.exe>
"""

import ctypes as c
import json
import os
import shutil
import subprocess
import sys
import tempfile
import threading
import time
from ctypes import wintypes as w
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

PORT = 8138
PAGE = b"""<!doctype html><title>Video page</title>
<video id="video" muted autoplay style="width:100vw;height:90vh;background:#333"></video><script>
const canvas = document.createElement('canvas');
[canvas.width, canvas.height] = [1280, 720];
const draw = canvas.getContext('2d');
let frame = 0;
setInterval(() => {
	draw.fillStyle = `hsl(${frame % 360} 80% 50%)`;
	draw.fillRect(0, 0, 1280, 720);
	draw.fillStyle = '#000';
	draw.font = '200px sans-serif';
	draw.fillText(frame++, 200, 400);
}, 33);
video.srcObject = canvas.captureStream(30);
video.play();
onclick = () => video.requestPictureInPicture?.();
</script>"""

user32, dwmapi = c.WinDLL("user32", use_last_error=True), c.WinDLL("dwmapi")
user32.SetProcessDpiAwarenessContext(c.c_void_p(-4))
HWND = w.HWND
ENUM = c.WINFUNCTYPE(w.BOOL, HWND, w.LPARAM)
user32.EnumWindows.argtypes = [ENUM, w.LPARAM]
user32.GetWindowTextW.argtypes = [HWND, w.LPWSTR, c.c_int]
user32.IsWindowVisible.argtypes = [HWND]
user32.IsWindow.argtypes = [HWND]
user32.GetWindowLongW.argtypes = [HWND, c.c_int]
user32.GetForegroundWindow.restype = HWND
user32.SetWindowPos.argtypes = [HWND, HWND] + [c.c_int] * 4 + [c.c_uint]
user32.PostMessageW.argtypes = [HWND, c.c_uint, w.WPARAM, w.LPARAM]
dwmapi.DwmGetWindowAttribute.argtypes = [HWND, w.DWORD, c.c_void_p, w.DWORD]
PROGRAMS, PROGRAMS_X86 = os.environ["ProgramFiles"], os.environ["ProgramFiles(x86)"]
BROWSERS = {
    "chrome": PROGRAMS + r"\Google\Chrome\Application\chrome.exe",
    "msedge": PROGRAMS_X86 + r"\Microsoft\Edge\Application\msedge.exe",
    "firefox": PROGRAMS + r"\Mozilla Firefox\firefox.exe",
}
FIREFOX = {"browser.aboutwelcome.enabled": False, "browser.shell.checkDefaultBrowser": False,
           "datareporting.policy.dataSubmissionEnabled": False,
           "termsofuse.bypassNotification": True}
WIDTH, HEIGHT = 1000, 400
CONTROL, SHIFT, ALT, PAGE_UP, PAGE_DOWN = 0x11, 0x10, 0x12, 0x21, 0x22


def windows():
    """The visible windows with a title, from front to back."""
    found = []
    user32.EnumWindows(ENUM(lambda hwnd, _: found.append(hwnd) or True), 0)
    return [hwnd for hwnd in found if user32.IsWindowVisible(hwnd) and title(hwnd)]


def title(hwnd):
    buffer = c.create_unicode_buffer(256)
    user32.GetWindowTextW(hwnd, buffer, 256)
    return buffer.value


def box(hwnd):
    """What shows of the window, as left, top, right, bottom."""
    r = w.RECT()
    dwmapi.DwmGetWindowAttribute(hwnd, 9, c.byref(r), c.sizeof(r))
    return r.left, r.top, r.right, r.bottom


def middle(hwnd):
    left, top, right, bottom = box(hwnd)
    return (left + right) // 2, (top + bottom) // 2


def floating():
    return next((h for h in windows() if user32.GetWindowLongW(h, -20) & 8
                 and title(h) != "EdgeStation"), None)


def press(*keys):
    for key in keys:
        user32.keybd_event(key, user32.MapVirtualKeyW(key, 0), 0, 0)
    for key in reversed(keys):
        user32.keybd_event(key, user32.MapVirtualKeyW(key, 0), 2, 0)


def click(x, y):
    user32.SetCursorPos(x, y)
    time.sleep(0.2)
    user32.mouse_event(2, 0, 0, 0, 0)
    time.sleep(0.05)
    user32.mouse_event(4, 0, 0, 0, 0)


def drag(start, end):
    user32.SetCursorPos(*start)
    time.sleep(0.2)
    user32.mouse_event(2, 0, 0, 0, 0)
    for step in range(1, 21):
        user32.SetCursorPos(*(a + (b - a) * step // 20 for a, b in zip(start, end)))
        time.sleep(0.02)
    user32.mouse_event(4, 0, 0, 0, 0)


def screen(name):
    subprocess.run(["powershell", "-NoProfile", "-Command", (
        "Add-Type -A System.Windows.Forms,System.Drawing;"
        "$s=[Windows.Forms.Screen]::PrimaryScreen.Bounds;"
        "$i=New-Object Drawing.Bitmap $s.Width,$s.Height;"
        "[Drawing.Graphics]::FromImage($i).CopyFromScreen(0,0,0,0,$i.Size);"
        f"$i.Save('{os.path.abspath('screens')}\\{name}.png')")])


def soon(get, seconds=6):
    end = time.time() + seconds
    while time.time() < end:
        if found := get():
            return found
        time.sleep(0.1)
    return None


class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        self.send_response(200)
        self.send_header("Content-Type", "text/html")
        self.end_headers()
        self.wfile.write(PAGE)

    def log_message(self, *_):
        pass


def start_edge():
    data = os.path.join(os.environ["APPDATA"], "com.edgestation.dashboard")
    shutil.rmtree(data, ignore_errors=True)
    os.makedirs(data)
    place = lambda id, widget, x, w: {"id": id, "widget": widget, "x": x, "y": 0, "w": w, "h": 2}
    area = {**place("area", "@contextual", 4, 4), "givesSpace": True, "contexts": [
        {**place("video", "floating-video", 0, 1), "whenBusy": True}]}
    page = lambda id, *items: {"id": id, "name": id, "cols": 8, "rows": 2, "items": items}
    settings = {"pages": [page("one", place("clock", "clock", 0, 4), area),
                          # The video has no place on page two. It comes by itself to page three.
                          {**page("two", place("todo", "todo", 0, 8)), "adapts": False},
                          page("three", place("todo", "todo", 0, 8))],
                "ambientIntroduced": True, "communityIntroduced": True}
    with open(os.path.join(data, "settings.json"), "w") as file:
        json.dump(settings, file)
    app = subprocess.Popen([sys.argv[1]])
    edge = soon(lambda: next((h for h in windows() if title(h) == "EdgeStation"), None), 60)
    if not edge:
        raise SystemExit("EdgeStation did not start")
    user32.SetWindowPos(edge, None, 0, 0, WIDTH, HEIGHT, 0x14)
    time.sleep(6)
    return app, edge


def start_browser(name):
    profile, before = tempfile.mkdtemp(), set(windows())
    url = f"http://127.0.0.1:{PORT}/"
    if name == "firefox":
        with open(os.path.join(profile, "user.js"), "w") as file:
            for key, value in FIREFOX.items():
                file.write(f"user_pref({json.dumps(key)}, {json.dumps(value)});\n")
        args = ["-no-remote", "-profile", profile, url]
    else:
        args = [f"--user-data-dir={profile}", "--no-first-run", "--no-default-browser-check", url]
    subprocess.Popen([BROWSERS[name], *args])
    window = soon(lambda: next((h for h in windows() if h not in before
                                and "Video page" in title(h)), None), 40)
    if not window:
        raise SystemExit(f"{name} did not start")
    user32.SetWindowPos(window, None, 0, HEIGHT, WIDTH, 768 - HEIGHT, 0x14)
    time.sleep(3)
    return window


def main():
    os.makedirs("screens", exist_ok=True)
    threading.Thread(
        target=ThreadingHTTPServer(("127.0.0.1", PORT), Handler).serve_forever, daemon=True
    ).start()
    app, edge = start_edge()
    failed = []
    screen("0-no-video")

    def check(browser, what, get, seconds=6):
        good = bool(soon(get, seconds))
        video = floating()
        print(f"  {'ok    ' if good else 'FAILED'} {what}: video={video and box(video)}", flush=True)
        screen(f"{browser}-{what.replace(' ', '-')}")
        if not good:
            failed.append(f"{browser}: {what}")
        if app.poll() is not None:
            raise SystemExit(f"EdgeStation stopped with code {app.returncode & 0xFFFFFFFF:#x}")

    def on_card():
        video = floating()
        if not video:
            return False
        left, top, right, bottom = box(video)
        inside = left >= WIDTH // 2 - 8 and top >= 0 and right <= WIDTH + 4 and bottom <= HEIGHT + 4
        full = right - left > WIDTH * 0.45 or bottom - top > HEIGHT * 0.9
        order = windows()
        return inside and full and order.index(video) < order.index(edge)

    def on_edge():
        video = floating()
        if not video:
            return False
        left, top, right, bottom = box(video)
        inside = left >= 0 and top >= 0 and right <= WIDTH + 4 and bottom <= HEIGHT + 4
        order = windows()
        return inside and bottom - top > HEIGHT * 0.7 and order.index(video) < order.index(edge)

    def behind():
        order, video = windows(), floating()
        return video in order and order.index(video) > order.index(edge)

    def steady(get):
        """True if `get` is still true a moment later, so nothing fights over the place."""
        return lambda: get() and (time.sleep(1.5) or get())

    try:
        for name in BROWSERS:
            print(name, flush=True)
            browser = start_browser(name)

            def pop_out():
                user32.SetForegroundWindow(browser)
                click(*middle(browser))
                # An older Firefox opens it only with its shortcut. Both would open two.
                if name == "firefox" and not soon(floating, 4):
                    press(CONTROL, SHIFT, 0xDD)

            pop_out()
            check(name, "comes to the card", steady(on_card), 12)
            click(300, 700)
            time.sleep(1)
            front = user32.GetForegroundWindow()
            click(*middle(floating() or edge))
            time.sleep(0.1)
            check(name, "a press gives the keyboard back",
                  steady(lambda: user32.GetForegroundWindow() == front))
            press(CONTROL, ALT, PAGE_DOWN)
            check(name, "goes behind on another page", steady(behind))
            press(CONTROL, ALT, PAGE_DOWN)
            check(name, "comes to a page that adapts", steady(on_edge))
            press(CONTROL, ALT, PAGE_UP)
            check(name, "goes behind again", steady(behind))
            press(CONTROL, ALT, PAGE_UP)
            check(name, "comes back with the page", steady(on_card))
            video = floating()
            if video:
                x, y = middle(video)
                drag((x - 120, y - 60), (300, 640))
                check(name, "stays where it is dropped",
                      steady(lambda: middle(floating() or edge)[1] > HEIGHT))
                x, y = middle(video)
                drag((x - 120, y - 60), (500, 150))
                check(name, "comes back when dropped on the Edge", steady(on_card))
                user32.PostMessageW(video, 0x10, 0, 0)
                check(name, "closes", lambda: not user32.IsWindow(video) or not floating())
                time.sleep(1)
                pop_out()
                check(name, "comes again", steady(on_card), 12)
            subprocess.run(["taskkill", "/f", "/t", "/im", os.path.basename(BROWSERS[name])],
                           capture_output=True)
            time.sleep(2)
        screen("9-no-video-again")
    finally:
        app.kill()
    if failed:
        raise SystemExit("Failed: " + "; ".join(failed))


main()
