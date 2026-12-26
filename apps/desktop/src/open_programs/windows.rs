//! The Windows side. A win event hook on the main thread reports each window that comes to the
//! front.

use std::cell::RefCell;

use tauri::AppHandle;
use windows::Win32::Foundation::{HWND, LPARAM};
use windows::Win32::Graphics::Dwm::{DWMWA_CLOAKED, DwmGetWindowAttribute};
use windows::Win32::UI::Accessibility::{HWINEVENTHOOK, SetWinEventHook, UnhookWinEvent};
use windows::Win32::UI::WindowsAndMessaging::{
    EVENT_SYSTEM_FOREGROUND, EnumWindows, GW_OWNER, GWL_EXSTYLE, GetClassNameW,
    GetForegroundWindow, GetShellWindow, GetWindow, GetWindowLongW, GetWindowTextLengthW,
    GetWindowThreadProcessId, IsWindowVisible, WINEVENT_OUTOFCONTEXT, WS_EX_TOOLWINDOW,
};
use windows::core::BOOL;

// Windows calls the hook on the main thread, and only that thread adds and removes it.
thread_local! {
    static WATCH: RefCell<Option<(AppHandle, HWINEVENTHOOK)>> = const { RefCell::new(None) };
}

pub fn set(app: AppHandle, enabled: bool) -> Result<(), String> {
    let handle = app.clone();
    // Windows sends the events to the thread that asked for them. That thread must run a
    // message loop, so use the main thread.
    app.run_on_main_thread(move || if enabled { start(handle) } else { stop() })
        .map_err(|error| error.to_string())
}

fn start(app: AppHandle) {
    WATCH.with_borrow_mut(|watch| {
        watch.get_or_insert_with(|| (app, hook()));
    });
    report();
}

fn stop() {
    if let Some((_, hook)) = WATCH.take() {
        unsafe {
            let _ = UnhookWinEvent(hook);
        }
    }
}

fn hook() -> HWINEVENTHOOK {
    let event = EVENT_SYSTEM_FOREGROUND;
    let hook =
        unsafe { SetWinEventHook(event, event, None, Some(on_event), 0, 0, WINEVENT_OUTOFCONTEXT) };
    if hook.is_invalid() {
        eprintln!("could not watch the window in front");
    }
    hook
}

unsafe extern "system" fn on_event(
    _: HWINEVENTHOOK,
    _: u32,
    _: HWND,
    _: i32,
    _: i32,
    _: u32,
    _: u32,
) {
    report();
}

/// Sends the program of the window that is in front now. The event can name a window that never
/// comes to the front (see `fullscreen`), so this does not use its window.
fn report() {
    let app = WATCH.with_borrow(|watch| watch.as_ref().map(|(app, _)| app.clone()));
    if let Some(app) = app {
        super::send(&app, owner(unsafe { GetForegroundWindow() }));
    }
}

/// The id of the process that owns `window`, or 0 when the window is gone.
fn owner(window: HWND) -> u32 {
    let mut process = 0;
    unsafe { GetWindowThreadProcessId(window, Some(&raw mut process)) };
    process
}

/// The processes of the windows that the taskbar shows, without the ones of this app. Windows
/// lists its windows from front to back, so the last used one comes first.
pub fn window_owners() -> Vec<u32> {
    let mut owners: Vec<u32> = Vec::new();
    unsafe {
        // It fails only when `collect` stops it, which never happens.
        let _ = EnumWindows(Some(collect), LPARAM(&raw mut owners as isize));
    }
    owners.retain(|&process| process != 0 && process != std::process::id());
    owners
}

unsafe extern "system" fn collect(window: HWND, owners: LPARAM) -> BOOL {
    if on_taskbar(window) {
        // `window_owners` gives its own list, and waits for the last call.
        unsafe { &mut *(owners.0 as *mut Vec<u32>) }.push(owner(window));
    }
    true.into()
}

fn on_taskbar(window: HWND) -> bool {
    unsafe {
        IsWindowVisible(window).as_bool()
            && window != GetShellWindow()
            && GetWindowTextLengthW(window) > 0
            && GetWindow(window, GW_OWNER).is_err()
            && GetWindowLongW(window, GWL_EXSTYLE) as u32 & WS_EX_TOOLWINDOW.0 == 0
            && !cloaked(window)
            && !framed(window)
    }
}

/// True for the frame of a store app. One system process owns the frames of all store apps, so
/// the owner does not tell which app it is.
fn framed(window: HWND) -> bool {
    let mut name = [0u16; 32];
    let length = unsafe { GetClassNameW(window, &mut name) } as usize;
    String::from_utf16_lossy(&name[..length]) == "ApplicationFrameWindow"
}

/// True for a window that Windows hides although it is visible, such as a store app that waits in
/// the background, or a window on another virtual desktop.
fn cloaked(window: HWND) -> bool {
    let mut cloaked = 0u32;
    let read = unsafe {
        let size = size_of::<u32>() as u32;
        DwmGetWindowAttribute(window, DWMWA_CLOAKED, (&raw mut cloaked).cast(), size)
    };
    read.is_ok() && cloaked != 0
}
