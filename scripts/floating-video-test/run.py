"""Checks on a real Windows desktop that the floating video of a browser comes to the Edge.

It starts EdgeStation with pages that show the Floating video widget while a video plays, then opens
picture-in-picture in real browsers, and looks where their windows are. Run it only on a test
machine, because it replaces the settings of EdgeStation.

    python scripts/floating-video-test/run.py <path of edgestation.exe> [chrome] [msedge] [firefox]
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
setInterval(async () => {
	const paused = await (await fetch('/paused')).json();
	if (paused !== video.paused) paused ? video.pause() : video.play();
}, 200);
onclick = () => video.requestPictureInPicture?.();
</script>"""

# A widget to touch. It has a button, a button with a sound, and a text field.
TAP = """export default { mount(el) {
	const rate = 8000, data = new Uint8Array(44 + rate), view = new DataView(data.buffer);
	const text = (at, value) => [...value].forEach((x, i) => (data[at + i] = x.charCodeAt()));
	text(0, 'RIFF'); view.setUint32(4, 36 + rate, true); text(8, 'WAVEfmt ');
	[[16, 16], [24, rate], [28, rate], [40, rate]].forEach(([at, n]) => view.setUint32(at, n, true));
	[[20, 1], [22, 1], [32, 1], [34, 8]].forEach(([at, n]) => view.setUint16(at, n, true));
	text(36, 'data');
	for (let i = 0; i < rate; i++) data[44 + i] = 128 + 40 * Math.sin(i / 3);
	const url = URL.createObjectURL(new Blob([data], { type: 'audio/wav' }));
	let count = 0;
	const button = (name, act) => {
		const b = document.createElement('button');
		b.style.cssText = 'display:block;width:100%;height:40%;font-size:40px';
		b.textContent = name;
		b.onclick = () => { b.textContent = `${name} ${++count}`; act?.(); };
		el.append(b);
	};
	const field = document.createElement('input');
	field.style.cssText = 'display:block;width:100%;height:20%;font-size:30px';
	button('Quiet');
	button('Sound', () => new Audio(url).play());
	el.append(field);
} };"""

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


class PointerInfo(c.Structure):
    _fields_ = [("pointerType", c.c_uint32), ("pointerId", c.c_uint32), ("frameId", c.c_uint32),
                ("pointerFlags", c.c_uint32), ("sourceDevice", w.HANDLE), ("hwndTarget", HWND),
                ("pixel", w.POINT), ("himetric", w.POINT), ("pixelRaw", w.POINT),
                ("himetricRaw", w.POINT), ("dwTime", w.DWORD), ("historyCount", c.c_uint32),
                ("inputData", c.c_int32), ("dwKeyStates", w.DWORD),
                ("performanceCount", c.c_uint64), ("buttonChangeType", c.c_uint32)]


class PointerTouchInfo(c.Structure):
    _fields_ = [("pointerInfo", PointerInfo), ("touchFlags", c.c_uint32),
                ("touchMask", c.c_uint32), ("contact", w.RECT), ("contactRaw", w.RECT),
                ("orientation", c.c_uint32), ("pressure", c.c_uint32)]


def touch(x, y):
    info = PointerTouchInfo()
    p = info.pointerInfo
    p.pointerType, p.pointerId, p.pixel = 2, 0, w.POINT(x, y)
    info.touchMask, info.orientation, info.pressure = 7, 90, 32000
    info.contact = w.RECT(x - 28, y - 28, x + 28, y + 28)
    # Down, then up, each in range and in contact as a finger is.
    for flags in (0x10002 | 0x4, 0x20002 | 0x4, 0x40000):
        p.pointerFlags = flags
        if not user32.InjectTouchInput(1, c.byref(info)):
            raise c.WinError(c.get_last_error())
        time.sleep(0.04)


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
    paused = False

    def do_GET(self):
        self.send_response(200)
        self.send_header("Content-Type", "text/html")
        self.end_headers()
        self.wfile.write(json.dumps(Handler.paused).encode() if self.path == "/paused" else PAGE)

    def log_message(self, *_):
        pass


def start_edge():
    data = os.path.join(os.environ["APPDATA"], "com.edgestation.dashboard")
    shutil.rmtree(data, ignore_errors=True)
    tap = os.path.join(data, "widgets", "tap")
    os.makedirs(tap)
    with open(os.path.join(tap, "main.js"), "w") as file:
        file.write(TAP)
    with open(os.path.join(tap, "manifest.json"), "w") as file:
        json.dump({"name": "Tap", "version": "1.0.0", "description": "A test.", "author": "Test",
                   "minAppVersion": "0.13.0", "main": "main.js", "size": {"w": 4, "h": 2}}, file)
    place = lambda id, widget, x, w: {"id": id, "widget": widget, "x": x, "y": 0, "w": w, "h": 2}
    # As version 0.13 saved it. The app makes a swap of it.
    area = {**place("area", "@contextual", 4, 4), "givesSpace": True, "contexts": [
        {**place("video", "floating-video", 0, 1), "whenBusy": True}]}
    swap = {"id": "swap", "when": {"widget": "floating-video"}, "takes": ["todo"],
            "puts": [place("three-floating-video", "floating-video", 0, 8)]}
    page = lambda id, *items: {"id": id, "name": id, "cols": 8, "rows": 2, "items": items}
    settings = {"pages": [page("one", place("tap", "tap", 0, 4), area),
                          # The video has no place on page two. It takes the one of a widget on page three.
                          page("two", place("todo", "todo", 0, 8)),
                          {**page("three", place("todo", "todo", 0, 8)), "swaps": [swap]}],
                # A question about a program of the test machine would cover the page.
                "askOnEdge": False,
                "ambientIntroduced": True, "communityIntroduced": True, "teachIntroduced": True}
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
    user32.InitializeTouchInjection(1, 1)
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

    def covered(seconds=2):
        """When the Edge was above the video in the next seconds, in seconds from now."""
        times, start = [], time.time()
        while (now := time.time() - start) < seconds:
            if behind():
                times.append(round(now, 2))
            time.sleep(0.03)
        return times

    def steady(get):
        """True if `get` is still true a moment later, so nothing fights over the place."""
        return lambda: get() and (time.sleep(1.5) or get())

    try:
        for name in sys.argv[2:] or BROWSERS:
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
            quiet, sound, field = ((WIDTH // 5, HEIGHT * part // 100) for part in (22, 58, 88))

            def stays_over(what, act):
                act()
                time.sleep(0.3)
                times = covered()
                seen = f"covered {times[0]} to {times[-1]} s, {len(times)} times" if times else ""
                if seen:
                    print("  ", what, seen, flush=True)
                check(name, what, lambda: not times, 0.1)

            stays_over("stays over a click", lambda: click(*quiet))
            stays_over("stays over a touch", lambda: touch(*quiet))
            stays_over("stays over a touch on a text field", lambda: touch(*field))
            stays_over("stays over a second touch on it", lambda: touch(*field))
            stays_over("stays over a touch beside it", lambda: touch(*quiet))
            press(ALT)
            user32.SetForegroundWindow(edge)
            stays_over("stays over the Edge in front", lambda: None)
            stays_over("stays over a click on the Edge in front", lambda: click(*quiet))
            stays_over("stays over a touch on the Edge in front", lambda: touch(*sound))
            Handler.paused = True
            stays_over("stays over a touch in a pause", lambda: touch(*sound))
            Handler.paused = False
            click(300, 700)
            press(CONTROL, ALT, PAGE_DOWN)
            check(name, "goes behind on another page", steady(behind))
            press(CONTROL, ALT, PAGE_DOWN)
            check(name, "takes the place of another widget", steady(on_edge))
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
