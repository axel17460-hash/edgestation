//! The macOS side, a stub. It lists no program and reports none.

use tauri::AppHandle;

pub fn set(_app: AppHandle, _enabled: bool) -> Result<(), String> {
    Ok(())
}

pub fn window_owners() -> Vec<u32> {
    Vec::new()
}
