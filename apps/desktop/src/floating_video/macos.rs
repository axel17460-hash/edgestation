//! The macOS side, a stub. The video stays where the browser opens it.

use tauri::{AppHandle, Rect, Runtime, Window};

pub fn set(_edge: &Window, on: bool) -> Result<(), String> {
    if on { Err("The floating video comes to the Edge only on Windows".into()) } else { Ok(()) }
}

pub fn place(_edge: &Window, _bounds: Option<Rect>) -> Result<(), String> {
    Ok(())
}

pub fn stop_soon<R: Runtime>(_app: &AppHandle<R>) {}
