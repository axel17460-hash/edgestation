//! The Windows side. Win event hooks on the main thread report the windows that open, close, move
//! or come to the front.

mod area;

use std::cell::RefCell;
use std::thread;
use std::time::{Duration, Instant};

use tauri::{AppHandle, Emitter, Manager, PhysicalPosition, PhysicalSize, Rect, Runtime, Window};
use windows::Win32::Foundation::{HWND, LPARAM, LRESULT, RECT, WPARAM};
use windows::Win32::Graphics::Dwm::{DWMWA_EXTENDED_FRAME_BOUNDS, DwmGetWindowAttribute};
use windows::Win32::UI::Accessibility::{HWINEVENTHOOK, SetWinEventHook, UnhookWinEvent};
use windows::Win32::UI::Input::KeyboardAndMouse::{
    GetAsyncKeyState, KEYBD_EVENT_FLAGS, KEYEVENTF_KEYUP, VK_LBUTTON, keybd_event,
};
use windows::Win32::UI::Shell::{DefSubclassProc, RemoveWindowSubclass, SetWindowSubclass};
use windows::Win32::UI::WindowsAndMessaging::{
    CHILDID_SELF, EVENT_OBJECT_DESTROY, EVENT_OBJECT_HIDE, EVENT_OBJECT_LOCATIONCHANGE,
    EVENT_OBJECT_SHOW, EVENT_SYSTEM_FOREGROUND, EVENT_SYSTEM_MOVESIZEEND,
    EVENT_SYSTEM_MOVESIZESTART, EnumWindows, GW_OWNER, GWL_EXSTYLE, GWL_STYLE, GetForegroundWindow,
    GetWindow, GetWindowLongW, GetWindowRect, GetWindowTextLengthW, GetWindowThreadProcessId,
    HWND_TOPMOST, IsIconic, IsWindow, IsWindowVisible, OBJID_WINDOW, SET_WINDOW_POS_FLAGS,
    SWP_ASYNCWINDOWPOS, SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSENDCHANGING, SWP_NOSIZE, SWP_NOZORDER,
    SetForegroundWindow, SetWindowPos, WINDOWPOS, WINEVENT_OUTOFCONTEXT, WM_NCDESTROY,
    WM_WINDOWPOSCHANGED, WS_EX_TOPMOST, WS_MAXIMIZEBOX,
};
use windows::core::BOOL;

use area::{Area, close, fit, holds};

use crate::changes::EDGE;
use crate::process::{file_name, image_path};

/// The event to the Edge. It is `true` while a floating video is open that can go on the Edge.
const EVENT: &str = "floating-video:changed";

/// The browsers whose floating video can come to the Edge.
const BROWSERS: [&str; 13] = [
    "arc.exe",
    "brave.exe",
    "chrome.exe",
    "chromium.exe",
    "firefox.exe",
    "floorp.exe",
    "librewolf.exe",
    "msedge.exe",
    "opera.exe",
    "thorium.exe",
    "vivaldi.exe",
    "waterfox.exe",
    "zen.exe",
];

/// The size limits of the browser apply to a normal move: Chrome allows 80% of the screen. This
/// move skips them. It does not wait for the browser, so a browser that hangs cannot stop the Edge.
const MOVE: SET_WINDOW_POS_FLAGS =
    SET_WINDOW_POS_FLAGS(SWP_NOACTIVATE.0 | SWP_NOSENDCHANGING.0 | SWP_ASYNCWINDOWPOS.0);
const RAISE: SET_WINDOW_POS_FLAGS = SET_WINDOW_POS_FLAGS(MOVE.0 | SWP_NOMOVE.0 | SWP_NOSIZE.0);

/// A browser can make its window a floating one just after it shows.
const SETTLE: Duration = Duration::from_millis(400);
/// How long the browser can still resize the window because of a move, for example for the scaling
/// of the other screen. A size that changes later comes from a video of another shape.
const AFTER_MOVE: Duration = Duration::from_secs(1);
/// The most moves in one `AFTER_MOVE`, so that this code and a browser never fight over the place.
const MAX_MOVES: u32 = 8;

struct Watch {
    app: AppHandle,
    edge: HWND,
    hooks: Vec<HWINEVENTHOOK>,
    video: Option<Video>,
    /// The last window in front that is not the video or a window of this app.
    front: Option<HWND>,
    /// The last state sent to the Edge.
    sent: Option<bool>,
}

struct Video {
    window: HWND,
    /// Reports the moves of the windows of the browser.
    moves: HWINEVENTHOOK,
    /// Where the browser opened it.
    home: Area,
    /// The shape of the video.
    shape: (i32, i32),
    /// The card that holds it. `None` while it is behind the Edge, or did not come to it yet.
    cell: Option<Area>,
    /// Where the last move put it.
    placed: Option<Area>,
    /// The start of the current burst of moves, and their number.
    burst: (Instant, u32),
    /// True while the user drags or resizes it.
    dragged: bool,
    /// True after the user took it off the Edge. Then it stays where the user put it.
    away: bool,
}

// Windows calls the hooks on the main thread, and only that thread adds and removes them.
thread_local! {
    static WATCH: RefCell<Option<Watch>> = const { RefCell::new(None) };
}

fn with_watch(run: impl FnOnce(&mut Watch)) {
    WATCH.with_borrow_mut(|watch| {
        if let Some(watch) = watch {
            run(watch);
        }
    });
}

pub fn set(edge: &Window, on: bool) -> Result<(), String> {
    let (handle, window) = (edge.clone(), edge.hwnd().map_err(|e| e.to_string())?.0 as isize);
    // Windows sends the events to the thread that asked for them. That thread must run a
    // message loop, so use the main thread.
    edge.run_on_main_thread(
        move || {
            if on { start(handle.app_handle(), HWND(window as _)) } else { stop() }
        },
    )
    .map_err(|error| error.to_string())
}

pub fn place(edge: &Window, bounds: Option<Rect>) -> Result<(), String> {
    let cell = bounds.map(|bounds| on_screen(edge, bounds)).transpose();
    let cell = cell.map_err(|error| error.to_string())?;
    edge.run_on_main_thread(move || {
        with_watch(|watch| {
            let edge = watch.edge;
            if let Some(video) = &mut watch.video {
                video.show_in(cell, edge);
            }
            watch.report();
        });
    })
    .map_err(|error| error.to_string())
}

/// `bounds` is in the page of `edge`.
fn on_screen(edge: &Window, bounds: Rect) -> tauri::Result<Area> {
    let scale = edge.scale_factor()?;
    let origin = edge.inner_position()?;
    let position: PhysicalPosition<i32> = bounds.position.to_physical(scale);
    let size: PhysicalSize<i32> = bounds.size.to_physical(scale);
    Ok(Area {
        x: origin.x + position.x,
        y: origin.y + position.y,
        width: size.width,
        height: size.height,
    })
}

pub fn stop_soon<R: Runtime>(app: &AppHandle<R>) {
    let _ = app.run_on_main_thread(stop);
}

fn start(app: &AppHandle, edge: HWND) {
    // It does nothing more if the window has it already.
    if !unsafe { SetWindowSubclass(edge, Some(keep_below), KEEP_BELOW, 0) }.as_bool() {
        eprintln!("could not watch the order of the Edge window");
    }
    WATCH.with_borrow_mut(|watch| {
        let watch = watch.get_or_insert_with(|| Watch {
            app: app.clone(),
            edge,
            hooks: vec![
                hook(EVENT_SYSTEM_FOREGROUND, EVENT_SYSTEM_FOREGROUND, 0),
                hook(EVENT_SYSTEM_MOVESIZESTART, EVENT_SYSTEM_MOVESIZEEND, 0),
                hook(EVENT_OBJECT_DESTROY, EVENT_OBJECT_HIDE, 0),
            ],
            video: None,
            front: None,
            sent: None,
        });
        // A new page needs the current state, also when it did not change.
        watch.sent = None;
        watch.look();
    });
}

fn stop() {
    if let Some(watch) = WATCH.take() {
        let _ = unsafe { RemoveWindowSubclass(watch.edge, Some(keep_below), KEEP_BELOW) };
        watch.hooks.into_iter().for_each(unhook);
        if let Some(video) = watch.video {
            unhook(video.moves);
            video.go_home();
        }
    }
}

/// Tells the Edge if there is a video for it.
fn send(app: &AppHandle, open: bool) {
    if let Err(error) = app.emit_to(EDGE, EVENT, open) {
        eprintln!("could not send the state of the floating video: {error}");
    }
}

fn hook(first: u32, last: u32, thread: u32) -> HWINEVENTHOOK {
    let hook = unsafe {
        SetWinEventHook(first, last, None, Some(on_event), 0, thread, WINEVENT_OUTOFCONTEXT)
    };
    if hook.is_invalid() {
        eprintln!("could not watch window events {first:#x} to {last:#x}");
    }
    hook
}

fn unhook(hook: HWINEVENTHOOK) {
    unsafe {
        let _ = UnhookWinEvent(hook);
    }
}

unsafe extern "system" fn on_event(
    _: HWINEVENTHOOK,
    event: u32,
    window: HWND,
    object: i32,
    child: i32,
    _: u32,
    _: u32,
) {
    // The events also tell of the parts of a window, the caret and the mouse pointer.
    if object == OBJID_WINDOW.0 && child == CHILDID_SELF as i32 {
        with_watch(|watch| watch.on_event(event, window));
    }
}

const KEEP_BELOW: usize = 2;

/// Puts the video back on top each time that the Edge window comes above the other windows. It does
/// that when it takes the keyboard, and at other times that no win event tells.
unsafe extern "system" fn keep_below(
    edge: HWND,
    message: u32,
    wparam: WPARAM,
    lparam: LPARAM,
    _id: usize,
    _data: usize,
) -> LRESULT {
    let result = unsafe { DefSubclassProc(edge, message, wparam, lparam) };
    match message {
        WM_WINDOWPOSCHANGED => {
            let flags = unsafe { (*(lparam.0 as *const WINDOWPOS)).flags };
            if !flags.contains(SWP_NOZORDER) {
                // Windows can send this during a call of this code, which has the watch then.
                WATCH.with(|watch| {
                    if let Ok(watch) = watch.try_borrow()
                        && let Some(video) = watch.as_ref().and_then(|watch| watch.video.as_ref())
                        && video.cell.is_some()
                    {
                        video.raise();
                    }
                });
            }
        }
        WM_NCDESTROY => {
            let _ = unsafe { RemoveWindowSubclass(edge, Some(keep_below), KEEP_BELOW) };
        }
        _ => {}
    }
    result
}

/// Runs `run` on the main thread after `wait`, if the watch is still on.
fn later(app: &AppHandle, wait: Duration, run: impl FnOnce(&mut Watch) + Send + 'static) {
    let app = app.clone();
    tauri::async_runtime::spawn_blocking(move || {
        thread::sleep(wait);
        let _ = app.run_on_main_thread(move || with_watch(run));
    });
}

impl Watch {
    fn on_event(&mut self, event: u32, window: HWND) {
        let edge = self.edge;
        let none = self.video.is_none();
        let video = self.video.as_mut().filter(|video| video.window == window);
        match (event, video) {
            (EVENT_OBJECT_SHOW, None) if none && of_browser(window) => {
                self.look();
                if self.video.is_none() {
                    later(&self.app, SETTLE, Self::look);
                }
            }
            (EVENT_OBJECT_DESTROY | EVENT_OBJECT_HIDE, Some(_)) => {
                if let Some(video) = self.video.take() {
                    unhook(video.moves);
                }
                // Another one can be open, for example of another browser.
                self.look();
            }
            (EVENT_SYSTEM_MOVESIZESTART, Some(video)) => video.dragged = true,
            (EVENT_SYSTEM_MOVESIZEEND, Some(video)) => {
                video.dropped(edge);
                self.report();
            }
            (EVENT_OBJECT_LOCATIONCHANGE, Some(video)) => video.moved(),
            (EVENT_SYSTEM_FOREGROUND, _) => self.fronted(),
            _ => {}
        }
    }

    /// Looks for a floating video if there is none, and tells the Edge.
    fn look(&mut self) {
        if self.video.is_none() {
            self.video = floating_window().and_then(Video::new);
        }
        self.report();
    }

    fn report(&mut self) {
        let open = self.video.as_ref().is_some_and(|video| !video.away);
        if self.sent != Some(open) {
            self.sent = Some(open);
            send(&self.app, open);
        }
    }

    /// Another window came to the front.
    fn fronted(&mut self) {
        // The event can name a window that never comes to the front (see `fullscreen`).
        let front = unsafe { GetForegroundWindow() };
        if let Some(video) = self.video.as_ref().filter(|video| video.window == front) {
            // A press on the video in the Edge took the keyboard from the app in front.
            if video.cell.is_some() {
                self.give_keyboard_back();
            }
        } else if !front.is_invalid() && owner(front) != std::process::id() {
            self.front = Some(front);
        }
    }

    /// Gives the keyboard back to the app that had it, after the press on the video ends. The Edge
    /// leaves the keyboard with that app too when the user touches it.
    fn give_keyboard_back(&self) {
        later(&self.app, Duration::from_millis(150), |watch| {
            let Some(video) = watch.video.as_ref().filter(|video| video.cell.is_some()) else {
                return;
            };
            if video.dragged || pressed() {
                watch.give_keyboard_back();
            } else if unsafe { GetForegroundWindow() } == video.window
                && let Some(front) = watch.front
            {
                bring_to_front(front);
            }
        });
    }
}

impl Video {
    fn new(window: HWND) -> Option<Self> {
        let home = frame(window)?;
        let thread = unsafe { GetWindowThreadProcessId(window, None) };
        Some(Self {
            window,
            moves: hook(EVENT_OBJECT_LOCATIONCHANGE, EVENT_OBJECT_LOCATIONCHANGE, thread),
            home,
            shape: (home.width, home.height),
            cell: None,
            placed: None,
            burst: (Instant::now(), 0),
            dragged: false,
            away: false,
        })
    }

    /// Shows the video in `cell`, or behind the window of the Edge without one.
    fn show_in(&mut self, cell: Option<Area>, edge: HWND) {
        if self.away {
            return;
        }
        match cell {
            Some(_) => {
                self.cell = cell;
                self.burst = (Instant::now(), 0);
                if !self.dragged {
                    self.go();
                }
            }
            None if self.cell.take().is_some() => {
                // The window of the Edge is always on top too, so the video stays a floating one.
                let _ = unsafe { SetWindowPos(self.window, Some(edge), 0, 0, 0, 0, RAISE) };
            }
            None => {}
        }
    }

    /// Moves the window to its cell, above the Edge.
    fn go(&mut self) {
        let Some(cell) = self.cell else { return };
        let place = fit(cell, self.shape);
        self.placed = Some(place);
        if !self.move_to(place) {
            // The browser runs as administrator, so Windows does not let this app move its window.
            self.cell = None;
            self.away = true;
        }
    }

    /// Moves what the user sees of the window to `area`. Some windows have a border that does not
    /// show around that.
    fn move_to(&self, area: Area) -> bool {
        let (Some(outer), Some(inner)) = (outer(self.window), frame(self.window)) else {
            return false;
        };
        let moved = unsafe {
            SetWindowPos(
                self.window,
                Some(HWND_TOPMOST),
                area.x + outer.x - inner.x,
                area.y + outer.y - inner.y,
                area.width + outer.width - inner.width,
                area.height + outer.height - inner.height,
                MOVE,
            )
        };
        if let Err(error) = &moved {
            eprintln!("could not move the floating video: {error}");
        }
        moved.is_ok()
    }

    fn raise(&self) {
        let _ = unsafe { SetWindowPos(self.window, Some(HWND_TOPMOST), 0, 0, 0, 0, RAISE) };
    }

    /// Puts the window back where the browser opened it, unless it never left.
    fn go_home(&self) {
        if self.placed.is_some() && !self.away {
            self.move_to(self.home);
        }
    }

    /// The window moved or changed its size. If this code did not do that, puts it back.
    fn moved(&mut self) {
        let (Some(placed), Some(now)) = (self.placed, frame(self.window)) else { return };
        if self.cell.is_none() || self.dragged || close(placed, now) {
            return;
        }
        if self.burst.0.elapsed() > AFTER_MOVE {
            self.burst = (Instant::now(), 0);
            // The next video can have another shape, and the browser fits its window to it.
            let near = |a: i32, b: i32| (a - b).abs() <= 4;
            if !near(placed.width, now.width) || !near(placed.height, now.height) {
                self.shape = (now.width, now.height);
            }
        }
        self.burst.1 += 1;
        if self.burst.1 <= MAX_MOVES {
            self.go();
        }
    }

    /// The user let go of the window. Off the Edge, it stays there. On the Edge, it goes back to
    /// its card, also after it was away.
    fn dropped(&mut self, edge: HWND) {
        self.dragged = false;
        let (Some(edge), Some(now)) = (outer(edge), frame(self.window)) else { return };
        if holds(edge, now) {
            self.away = false;
            self.go();
        } else if self.cell.take().is_some() {
            self.away = true;
        }
    }
}

/// The floating video that is on top of the others.
fn floating_window() -> Option<HWND> {
    let mut found: Option<HWND> = None;
    unsafe {
        // It fails when `find` stops it.
        let _ = EnumWindows(Some(find), LPARAM(&raw mut found as isize));
    }
    found
}

unsafe extern "system" fn find(window: HWND, found: LPARAM) -> BOOL {
    if !floats(window) || !of_browser(window) {
        return true.into();
    }
    // `floating_window` gives its own value, and waits for the last call.
    unsafe { *(found.0 as *mut Option<HWND>) = Some(window) };
    false.into()
}

/// True for a window of the kind that browsers use for a floating video. Its title is in the
/// language of the user, or the title of the page, so it does not tell. The window is always on
/// top and cannot be maximized. A browser window that the user pinned on top with another tool
/// can. Menus and tips have an owner or no title.
fn floats(window: HWND) -> bool {
    unsafe {
        IsWindowVisible(window).as_bool()
            && !IsIconic(window).as_bool()
            && GetWindowLongW(window, GWL_EXSTYLE) as u32 & WS_EX_TOPMOST.0 != 0
            && GetWindowLongW(window, GWL_STYLE) as u32 & WS_MAXIMIZEBOX.0 == 0
            && GetWindow(window, GW_OWNER).is_err()
            && GetWindowTextLengthW(window) > 0
    }
}

fn of_browser(window: HWND) -> bool {
    image_path(owner(window) as usize)
        .is_some_and(|path| BROWSERS.contains(&file_name(&path).to_lowercase().as_str()))
}

/// The id of the process that owns `window`, or 0 when the window is gone.
fn owner(window: HWND) -> u32 {
    let mut process = 0;
    unsafe { GetWindowThreadProcessId(window, Some(&raw mut process)) };
    process
}

fn area(rect: RECT) -> Area {
    let RECT { left, top, right, bottom } = rect;
    Area { x: left, y: top, width: right - left, height: bottom - top }
}

/// The whole window, with the borders that do not show.
fn outer(window: HWND) -> Option<Area> {
    let mut rect = RECT::default();
    unsafe { GetWindowRect(window, &mut rect) }.ok()?;
    Some(area(rect))
}

/// What the user sees of the window.
fn frame(window: HWND) -> Option<Area> {
    let mut rect = RECT::default();
    let size = size_of::<RECT>() as u32;
    let to = (&raw mut rect).cast();
    unsafe { DwmGetWindowAttribute(window, DWMWA_EXTENDED_FRAME_BOUNDS, to, size) }.ok()?;
    Some(area(rect))
}

/// True while a finger or the mouse button is down. Windows gives a touch as the left button too.
fn pressed() -> bool {
    unsafe { GetAsyncKeyState(i32::from(VK_LBUTTON.0)) < 0 }
}

/// Windows lets only the app that got the last input choose the window in front. A key that no
/// app knows is such an input. The video has the keyboard then, so no other app gets the key.
fn bring_to_front(window: HWND) {
    const NO_KEY: u8 = 0xE8;
    unsafe {
        if !IsWindow(Some(window)).as_bool() {
            return;
        }
        keybd_event(NO_KEY, 0, KEYBD_EVENT_FLAGS(0), 0);
        keybd_event(NO_KEY, 0, KEYEVENTF_KEYUP, 0);
        let _ = SetForegroundWindow(window);
    }
}
