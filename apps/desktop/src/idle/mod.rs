//! Tells when the user last touched, typed or moved the mouse, in any app. An update waits for a
//! quiet moment, because it closes the Edge for a few seconds.

#[cfg_attr(windows, path = "windows.rs")]
#[cfg_attr(target_os = "linux", path = "linux.rs")]
#[cfg_attr(target_os = "macos", path = "macos.rs")]
mod native;

/// A mark that changes with each input to any app. The page reads it again later, and an equal
/// mark means that nobody used the PC in between. `None` if the system cannot tell.
#[tauri::command]
pub fn idle_mark() -> Option<u32> {
    native::last_input()
}
