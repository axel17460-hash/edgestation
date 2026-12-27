use windows::Win32::Media::Audio::{AudioSessionStateActive, IMMDevice, ISimpleAudioVolume};
use windows::Win32::Storage::FileSystem::QueryDosDeviceW;
use windows::core::{HSTRING, Interface, Result};

use super::sessions::{Session, sessions};
use crate::audio::App;
use crate::process;

/// The apps on `output`, each with all its sessions.
pub(super) unsafe fn apps(output: &IMMDevice) -> Result<Vec<App>> {
    unsafe {
        let drives = drives();
        let mut apps: Vec<App> = Vec::new();
        let mut system = None;
        for Session { id, name, path, control } in sessions(output)? {
            let volume: ISimpleAudioVolume = control.cast()?;
            let level = volume.GetMasterVolume()?;
            let muted = volume.GetMute()?.as_bool();
            let active = control.GetState()? == AudioSessionStateActive;
            if let Some(app) = apps.iter_mut().chain(system.as_mut()).find(|app| app.id == id) {
                app.volume = app.volume.max(level);
                app.muted &= muted;
                app.active |= active;
                continue;
            }
            let is_system = path.is_none();
            let app = App {
                id,
                name,
                path: path.as_deref().and_then(|path| dos_path(&drives, path)),
                program: path.as_deref().map(|path| process::file_name(path).to_owned()),
                volume: level,
                muted,
                active,
            };
            if is_system {
                system = Some(app);
            } else {
                apps.push(app);
            }
        }
        apps.sort_by_cached_key(|app| app.name.to_lowercase());
        apps.extend(system);
        Ok(apps)
    }
}

/// Each drive letter with its kernel device, for example `C:` and `\Device\HarddiskVolume3`.
fn drives() -> Vec<(String, String)> {
    let mut drives = Vec::new();
    for letter in 'A'..='Z' {
        let drive = format!("{letter}:");
        let mut target = [0u16; 512];
        let length = unsafe { QueryDosDeviceW(&HSTRING::from(&drive), Some(&mut target)) };
        // The buffer can hold more than one target, each with a NUL at the end. The first
        // target is the current one.
        let first = target[..length as usize].split(|&c| c == 0).next().unwrap_or_default();
        if !first.is_empty() {
            drives.push((drive, String::from_utf16_lossy(first)));
        }
    }
    drives
}

/// Changes kernel path `path` (`\Device\HarddiskVolume3\Program Files\...`) to a path with a
/// drive letter (`C:\Program Files\...`). Returns `None` if no drive letter points to teh device.
fn dos_path(drives: &[(String, String)], path: &str) -> Option<String> {
    drives.iter().find_map(|(drive, device)| {
        let rest = path.strip_prefix(device.as_str())?;
        rest.starts_with('\\').then(|| format!("{drive}{rest}"))
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn puts_a_drive_letter_on_kernel_paths() {
        let drives = [
            ("C:".to_owned(), r"\Device\HarddiskVolume1".to_owned()),
            ("D:".to_owned(), r"\Device\HarddiskVolume10".to_owned()),
        ];
        let path = |path| dos_path(&drives, path);
        assert_eq!(path(r"\Device\HarddiskVolume1\a.exe").as_deref(), Some(r"C:\a.exe"));
        assert_eq!(path(r"\Device\HarddiskVolume10\b.exe").as_deref(), Some(r"D:\b.exe"));
        assert_eq!(path(r"\Device\HarddiskVolume2\c.exe"), None);
    }
}
