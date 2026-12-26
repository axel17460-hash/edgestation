//! Holds the floating video of a browser (picture-in-picture) in a card of the Edge. The browser
//! keeps the window and its controls. This code only moves the window over the card when it opens,
//! and puts it back when no widget wants it.
//!
//! The system calls this code when a window opens, closes or moves, so nothing polls. Nothing
//! listens while no widget holds a place for the video.

#[cfg_attr(windows, path = "windows/mod.rs")]
#[cfg_attr(target_os = "linux", path = "linux.rs")]
#[cfg_attr(target_os = "macos", path = "macos.rs")]
mod native;

use serde::Deserialize;
use tauri::webview::PageLoadPayload;
use tauri::{LogicalPosition, LogicalSize, Manager, Rect, Runtime, Webview, Window};

use crate::changes::{EDGE, edge_reloads};

/// The place of the video in CSS pixels, from the top left of the page.
#[derive(Deserialize)]
pub struct Bounds {
    x: f64,
    y: f64,
    width: f64,
    height: f64,
}

/// Starts or stops the watch for a floating video. A start sends the current state at once. A
/// stop puts the video back where the browser opened it.
#[tauri::command]
pub fn floating_video_watch(window: Window, on: bool) -> Result<(), String> {
    if window.label() != EDGE {
        return Err("Only the pages of the Edge can hold the floating video".into());
    }
    native::set(&window, on)
}

/// Puts the floating video in the middle of `bounds`, as large as fits. Without `bounds`, a video
/// that is on the Edge goes behind the Edge window, where it still plays. A video that did not
/// come to the Edge yet stays where it is.
#[tauri::command]
pub fn floating_video_place(window: Window, bounds: Option<Bounds>) -> Result<(), String> {
    let rect = |b: Bounds| Rect {
        position: LogicalPosition::new(b.x, b.y).into(),
        size: LogicalSize::new(b.width, b.height).into(),
    };
    native::place(&window, bounds.map(rect))
}

/// A reload of the Edge page drops its widgets, but does not unmount them. This puts the video
/// back. The new page asks for it again.
pub fn stop_on_reload<R: Runtime>(page: &Webview<R>, payload: &PageLoadPayload<'_>) {
    if edge_reloads(page, payload) {
        native::stop_soon(page.window().app_handle());
    }
}
