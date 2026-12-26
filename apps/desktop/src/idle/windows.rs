//! The Windows side. Windows keeps the time of the last input of the session.

use windows::Win32::UI::Input::KeyboardAndMouse::{GetLastInputInfo, LASTINPUTINFO};

pub fn last_input() -> Option<u32> {
    let mut info =
        LASTINPUTINFO { cbSize: size_of::<LASTINPUTINFO>() as u32, ..Default::default() };
    unsafe { GetLastInputInfo(&mut info) }.as_bool().then_some(info.dwTime)
}
