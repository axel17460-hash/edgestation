//! The Linux side. The app does not read the input time here, so an update waits for a tap or for the
//! next launch.

pub fn last_input() -> Option<u32> {
    None
}
