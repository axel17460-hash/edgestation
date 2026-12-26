//! The macOS side, a first version. The Edge window can take the focus untill `give_back`, but
//! the focus then stays with this app. The real side gives it back to the app that was in front.

use tauri::{Runtime, Window};

/// Lets the Edge window take the focus. It stores no other app, so it returns false.
pub fn remember<R: Runtime>(own: &Window<R>) -> tauri::Result<bool> {
    own.set_focusable(true)?;
    Ok(false)
}

pub fn give_back<R: Runtime>(own: Option<Window<R>>) -> bool {
    let Some(own) = own else { return false };
    let had = own.is_focused().unwrap_or(false);
    let _ = own.set_focusable(false);
    had
}

/// Only the Windows side needs this.
pub fn let_next_come_forward() {}
