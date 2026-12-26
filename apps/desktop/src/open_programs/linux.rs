//! The Linux side, on X11. A thread listens to the root window, where the window manager reports
//! the active window. The thread has its own connection, and it ends when the watch stops.

use std::sync::{Arc, Mutex, PoisonError};
use std::thread;

use tauri::AppHandle;
use x11rb::connection::Connection;
use x11rb::protocol::Event;
use x11rb::protocol::xproto::{
    AtomEnum, ChangeWindowAttributesAux, ClientMessageEvent, ConnectionExt as _, CreateWindowAux,
    EventMask, Window, WindowClass,
};

use crate::os::linux::x11::{X11, error, kept};

/// The connection of the thread, and its own window. `stop` sends an event to that window,
/// which wakes the thread so it can end.
static RUNNING: Mutex<Option<(Arc<X11>, Window)>> = Mutex::new(None);

pub fn set(app: AppHandle, enabled: bool) -> Result<(), String> {
    stop();
    if enabled { start(app) } else { Ok(()) }
}

fn start(app: AppHandle) -> Result<(), String> {
    let x11 = Arc::new(X11::connect()?);
    let conn = &x11.conn;
    let wake = conn.generate_id().map_err(error)?;
    let only_input = CreateWindowAux::new();
    conn.create_window(0, wake, x11.root, -1, -1, 1, 1, 0, WindowClass::INPUT_ONLY, 0, &only_input)
        .map_err(error)?;
    let root_events = ChangeWindowAttributesAux::new().event_mask(EventMask::PROPERTY_CHANGE);
    conn.change_window_attributes(x11.root, &root_events).map_err(error)?;
    conn.flush().map_err(error)?;
    *RUNNING.lock().unwrap_or_else(PoisonError::into_inner) = Some((Arc::clone(&x11), wake));
    thread::Builder::new()
        .name("open programs watch".into())
        .spawn(move || listen(&x11, wake, &app))
        .map(drop)
        .map_err(|error| error.to_string())
}

fn stop() {
    if let Some((x11, wake)) = RUNNING.lock().unwrap_or_else(PoisonError::into_inner).take() {
        let event = ClientMessageEvent::new(32, wake, AtomEnum::NONE, [0u32; 5]);
        let _ = x11.conn.send_event(false, wake, EventMask::NO_EVENT, event);
        let _ = x11.conn.flush();
    }
}

/// The thread. It ends when `wake` gets an event or the connection fails.
fn listen(x11: &X11, wake: Window, app: &AppHandle) {
    let report = || {
        if let Some(pid) = x11.active().and_then(|window| x11.pid_of(window)) {
            super::send(app, pid);
        }
    };
    report();
    while let Ok(event) = x11.conn.wait_for_event() {
        match event {
            Event::ClientMessage(event) if event.window == wake => break,
            Event::PropertyNotify(event) if event.atom == x11.atoms._NET_ACTIVE_WINDOW => report(),
            _ => {}
        }
    }
    let _ = x11.conn.destroy_window(wake);
    let _ = x11.conn.flush();
}

/// The processes of the windows that the window manager lists, without the ones of this app.
/// The front window comes first.
pub fn window_owners() -> Vec<u32> {
    let Some(x11) = kept() else { return Vec::new() };
    let mut owners: Vec<u32> =
        x11.windows().into_iter().filter_map(|window| x11.pid_of(window)).collect();
    owners.retain(|&process| process != std::process::id());
    owners
}
