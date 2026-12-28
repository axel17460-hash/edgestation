"""Checks on a real Windows desktop that typed keys reach a page in a web view of the Edge.

It starts EdgeStation with the URL widget on a local page, and a second program that stands for a
game. Then it touches and types as a user does, and looks where the keys arrive. Run it only on a
test machine, because it replaces the settings of EdgeStation.

    python scripts/typing-test/run.py <path of edgestation.exe>
"""

import ctypes as c
import json
import os
import shutil
import subprocess
import sys
import threading
import time
from ctypes import wintypes as w
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

PORT = 8137
PAGE = """<!doctype html><title>Typing test</title>
<style>*{margin:0;box-sizing:border-box}textarea,div{display:block;width:100%;height:40vh;font-size:24px}</style>
<textarea id="field"></textarea><div id="other">Not a text field</div>
<script>
const log = (text) => fetch('/log', { method: 'POST', body: text });
for (const type of ['pointerdown', 'click', 'keydown'])
	addEventListener(type, (e) => log(`${type} ${e.key ?? e.pointerType} on ${e.target.id}`), true);
for (const type of ['focus', 'blur']) window.addEventListener(type, () => log(`window ${type}`));
field.addEventListener('input', () => fetch('/typed', { method: 'POST', body: field.value }));
</script>"""

GAME = """
import tkinter as tk, sys
root = tk.Tk(); root.title('Stand-in game'); root.geometry('600x200+50+450')
text = tk.StringVar()
def key(event):
    text.set(text.get() + event.char)
    open(sys.argv[1], 'w').write(text.get())
root.bind('<Key>', key); tk.Label(root, textvariable=text).pack(); root.mainloop()
"""

user32 = c.WinDLL("user32", use_last_error=True)
user32.SetProcessDpiAwarenessContext(c.c_void_p(-4))
HWND = w.HWND
user32.GetForegroundWindow.restype = HWND
user32.GetParent.restype = HWND
user32.GetParent.argtypes = [HWND]
user32.GetClassNameW.argtypes = [HWND, w.LPWSTR, c.c_int]
user32.GetWindowTextW.argtypes = [HWND, w.LPWSTR, c.c_int]
user32.GetWindowRect.argtypes = [HWND, c.POINTER(w.RECT)]
user32.GetWindowThreadProcessId.argtypes = [HWND, c.POINTER(w.DWORD)]
user32.SetWindowPos.argtypes = [HWND, HWND] + [c.c_int] * 4 + [c.c_uint]
user32.IsWindowVisible.argtypes = [HWND]
user32.WindowFromPoint.restype = HWND
user32.GetWindowRgnBox.argtypes = [HWND, c.POINTER(w.RECT)]
user32.WindowFromPoint.argtypes = [w.POINT]
ENUM = c.WINFUNCTYPE(w.BOOL, HWND, w.LPARAM)
user32.EnumWindows.argtypes = [ENUM, w.LPARAM]
user32.EnumChildWindows.argtypes = [HWND, ENUM, w.LPARAM]


class GuiThreadInfo(c.Structure):
    _fields_ = [("cbSize", w.DWORD), ("flags", w.DWORD), ("active", HWND), ("focus", HWND),
                ("capture", HWND), ("menu", HWND), ("move", HWND), ("caret", HWND),
                ("rcCaret", w.RECT)]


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


def text_of(call, hwnd):
    buffer = c.create_unicode_buffer(256)
    call(hwnd, buffer, 256)
    return buffer.value


def describe(hwnd):
    if not hwnd:
        return "none"
    chain = []
    while hwnd:
        chain.append(f"{text_of(user32.GetClassNameW, hwnd)}#{hwnd:x}")
        hwnd = user32.GetParent(hwnd)
    return " < ".join(chain)


def keyboard():
    front = user32.GetForegroundWindow()
    thread = user32.GetWindowThreadProcessId(front, None) if front else 0
    info = GuiThreadInfo(cbSize=c.sizeof(GuiThreadInfo))
    user32.GetGUIThreadInfo(thread, c.byref(info))
    title = text_of(user32.GetWindowTextW, front) if front else ""
    return f"front={title!r} focus={describe(info.focus)}"


def windows(parent=None):
    found = []
    each = ENUM(lambda hwnd, _: found.append(hwnd) or True)
    if parent:
        user32.EnumChildWindows(parent, each, 0)
    else:
        user32.EnumWindows(each, 0)
    return found


def rect(hwnd):
    r = w.RECT()
    user32.GetWindowRect(hwnd, c.byref(r))
    return r


def touch(x, y, half=2):
    info = PointerTouchInfo()
    p = info.pointerInfo
    p.pointerType, p.pointerId, p.pixel = 2, 0, w.POINT(x, y)
    info.touchMask, info.orientation, info.pressure = 7, 90, 32000
    info.contact = w.RECT(x - half, y - half, x + half, y + half)
    # Down, then up, each in range and in contact as a finger is.
    for flags in (0x10002 | 0x4, 0x20002 | 0x4, 0x40000):
        p.pointerFlags = flags
        if not user32.InjectTouchInput(1, c.byref(info)):
            raise c.WinError(c.get_last_error())
        time.sleep(0.04)


def finger(x, y):
    """A touch as wide as a finger on the Xeneon Edge, about 8 mm at 183 dpi."""
    touch(x, y, 28)


def click(x, y):
    user32.SetCursorPos(x, y)
    time.sleep(0.1)
    user32.mouse_event(2, 0, 0, 0, 0)
    time.sleep(0.05)
    user32.mouse_event(4, 0, 0, 0, 0)


def press(text):
    for char in text:
        code = ord(char.upper())
        user32.keybd_event(code, user32.MapVirtualKeyW(code, 0), 0, 0)
        time.sleep(0.03)
        user32.keybd_event(code, user32.MapVirtualKeyW(code, 0), 2, 0)
        time.sleep(0.03)


def shapes(edge):
    """The windows in the Edge, with the box of the region that clips each one."""
    found = []
    for hwnd in windows(edge):
        if text_of(user32.GetClassNameW, hwnd) == "WRY_WEBVIEW":
            r, box = rect(hwnd), w.RECT()
            kind = user32.GetWindowRgnBox(hwnd, c.byref(box))
            found.append((r.left, r.top, r.right, r.bottom, bool(user32.IsWindowVisible(hwnd)),
                          kind, box.left, box.top, box.right, box.bottom))
    return found


def picture(name):
    """Saves the screen, to see after the test why a check failed."""
    os.makedirs("typing-test", exist_ok=True)
    path = os.path.abspath(os.path.join("typing-test", name.replace(" ", "-") + ".png"))
    subprocess.run(["powershell", "-NoProfile", "-Command", f"""
        Add-Type -AssemblyName System.Drawing, System.Windows.Forms
        $size = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds.Size
        $image = New-Object System.Drawing.Bitmap $size.Width, $size.Height
        [System.Drawing.Graphics]::FromImage($image).CopyFromScreen(0, 0, 0, 0, $size)
        $image.Save('{path}')"""], check=False)


def wait_for(what, get, seconds=90):
    end = time.time() + seconds
    while time.time() < end:
        found = get()
        if found:
            return found
        time.sleep(0.5)
    raise SystemExit(f"No {what} after {seconds} s")


state = {"typed": "", "loaded": False}


class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        state["loaded"] = True
        self.send_response(200)
        self.send_header("Content-Type", "text/html")
        self.end_headers()
        self.wfile.write(PAGE.encode())

    def do_POST(self):
        body = self.rfile.read(int(self.headers["Content-Length"])).decode()
        if self.path == "/typed":
            state["typed"] = body
        else:
            print(f"    page: {body}", flush=True)
        self.send_response(204)
        self.end_headers()

    def log_message(self, *_):
        pass


def main():
    threading.Thread(
        target=ThreadingHTTPServer(("127.0.0.1", PORT), Handler).serve_forever, daemon=True
    ).start()
    data = os.path.join(os.environ["APPDATA"], "com.edgestation.dashboard")
    shutil.rmtree(data, ignore_errors=True)
    os.makedirs(data)
    item = {"id": "page", "widget": "url", "x": 0, "y": 0, "w": 8, "h": 2,
            "settings": {"url": f"http://127.0.0.1:{PORT}/", "layout": "desktop"}}
    settings = {"pages": [{"id": "home", "name": "Home", "cols": 8, "rows": 2, "items": [item]}],
                "ambientIntroduced": True, "communityIntroduced": True, "teachIntroduced": True}
    with open(os.path.join(data, "settings.json"), "w") as file:
        json.dump(settings, file)

    typed_in_game = os.path.join(os.environ["TEMP"], "typed-in-game.txt")
    open(typed_in_game, "w").close()
    in_game = lambda: open(typed_in_game).read()

    app = subprocess.Popen([sys.argv[1]])
    edge = wait_for("Edge window", lambda: next(
        (h for h in windows() if text_of(user32.GetWindowTextW, h) == "EdgeStation"
         and user32.IsWindowVisible(h)), None))
    user32.SetWindowPos(edge, None, 0, 0, 1000, 400, 0x14)
    wait_for("page", lambda: state["loaded"])
    time.sleep(6)

    # The view is the wry window that does not fill the Edge.
    full = rect(edge)
    view = wait_for("view", lambda: next(
        (h for h in windows(edge) if text_of(user32.GetClassNameW, h) == "WRY_WEBVIEW"
         and 0 <= rect(h).left and rect(h).right - rect(h).left < full.right - full.left), None))
    box = rect(view)
    print("Edge", full.left, full.top, full.right, full.bottom,
          "view", box.left, box.top, box.right, box.bottom, flush=True)
    middle = (box.left + box.right) // 2
    field = (middle, box.top + (box.bottom - box.top) // 5)
    other = (middle, box.top + (box.bottom - box.top) * 3 // 5)
    button = (box.right - 32, box.bottom - 32)

    game = subprocess.Popen([sys.executable, "-c", GAME, typed_in_game])
    time.sleep(3)
    user32.InitializeTouchInjection(1, 1)
    game_at = (350, 600)
    failed = []

    def check(name, steps, keys, target):
        print(f"== {name}", flush=True)
        for act, at in steps:
            act(*at)
            time.sleep(1)
            under = describe(user32.WindowFromPoint(w.POINT(*at)))
            print(f"    after {act.__name__}: {keyboard()} under={under}", flush=True)
        page, game_text = state["typed"], in_game()
        press(keys)
        time.sleep(1)
        got = {"page": state["typed"][len(page):], "game": in_game()[len(game_text):]}
        want = {"page": "", "game": "", target: keys}
        print(f"    {'ok' if got == want else 'FAILED'}: {got}", flush=True)
        if got != want:
            failed.append(name)
            picture(name)
            print("    shapes:", shapes(edge), flush=True)
            import base64, glob
            small = subprocess.run(["powershell", "-NoProfile", "-Command", """
                Add-Type -AssemblyName System.Drawing
                $f = (Get-ChildItem typing-test/*.png | Sort-Object LastWriteTime | Select-Object -Last 1).FullName
                $i = [System.Drawing.Image]::FromFile($f)
                $b = New-Object System.Drawing.Bitmap $i, ([int]($i.Width/1.5)), ([int]($i.Height/1.5))
                $b.Save("$pwd/small.jpg", [System.Drawing.Imaging.ImageFormat]::Jpeg)"""], check=False)
            if len(failed) < 3:
                data64 = base64.b64encode(open("small.jpg", "rb").read()).decode()
                for i in range(0, len(data64), 4000):
                    print(f"IMG{len(failed)} {data64[i:i + 4000]}", flush=True)

    play = (click, game_at)
    try:
        check("the game has the keyboard", [play], "a", "game")
        check("a touch beside the text field leaves it there", [play, (touch, other)], "b", "game")
        check("a touch on the text field takes it", [play, (touch, field)], "cd", "page")
        check("a second touch on the text field keeps it", [(touch, field)], "ef", "page")
        check("a click in the game gives it back", [play], "g", "game")
        # The view starts 21 px in. The first 8 px are the border that resizes a window that is not
        # full screen, and it takes the touch.
        check("a touch on the Edge beside the view gives it back",
              [(touch, field), (touch, (15, 200))], "s", "game")
        check("a second round works too", [(touch, field)], "hi", "page")
        check("the keyboard button gives it back", [(touch, button)], "j", "game")
        check("a mouse click on the text field takes it", [play, (click, field)], "kl", "page")
        check("the keyboard button, then the text field",
              [play, (touch, button), (touch, field)], "mn", "page")
        check("a finger on the text field takes it", [play, (finger, field)], "op", "page")
        near = (button[0] - 12, button[1] - 8)
        check("a finger on the keyboard button gives it back", [(finger, near)], "q", "game")
        check("a finger on the keyboard button takes it", [(finger, near)], "r", "page")
    finally:
        app.kill()
        game.kill()
    if failed:
        raise SystemExit("Failed: " + "; ".join(failed))


main()
