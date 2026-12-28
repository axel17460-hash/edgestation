//! The Windows side: WebView2, through the controller that Tauri gives each view. Each view is in
//! a window of its own, from wry.

mod capture;
mod events;
mod profiles;
mod shape;
mod text_fields;
mod user_agent;

use tauri::{Rect, Runtime, Webview};
use windows::Win32::Foundation::HWND;
use windows::Win32::UI::Controls::RegisterTouchHitTestingWindow;
use windows::Win32::UI::WindowsAndMessaging::{GA_ROOT, GetAncestor, TOUCH_HIT_TESTING_NONE};

pub use capture::capture;
pub use events::{keep_fullscreen, mute, report_loads, report_sources};
pub use profiles::release;
pub use shape::shape;
pub use text_fields::report_text_fields;
pub use user_agent::present_as;

/// A new view is where Tauri put it. Windows sends a touch to the window that is most under the
/// finger. The holes of a view are smaller than a finger, so the view would get the touches on the
/// buttons in them. This makes the window under the center of the finger get the touch.
pub fn added<R: Runtime>(webview: &Webview<R>, _rect: Rect) -> tauri::Result<()> {
    webview.with_webview(move |platform| {
        let mut view = HWND::default();
        // SAFETY: the controller is alive while its webview is, and this runs on the thread of
        // both windows.
        unsafe {
            let _ = platform.controller().ParentWindow(&mut view);
            for window in [GetAncestor(view, GA_ROOT), view] {
                let _ = RegisterTouchHitTestingWindow(window, TOUCH_HIT_TESTING_NONE);
            }
        }
    })
}

pub fn set_bounds<R: Runtime>(webview: &Webview<R>, rect: Rect) -> tauri::Result<()> {
    webview.set_bounds(rect)
}

/// The focus of a view is enough for it to take the typed text.
pub fn take_keyboard<R: Runtime>(_webview: &Webview<R>) -> tauri::Result<()> {
    Ok(())
}
