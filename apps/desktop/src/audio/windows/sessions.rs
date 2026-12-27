use std::collections::HashMap;

use windows::Win32::Foundation::S_OK;
use windows::Win32::Media::Audio::{
    AudioSessionStateExpired, IAudioSessionControl2, IAudioSessionManager2, IMMDevice,
    IMMDeviceEnumerator, eConsole, eRender,
};
use windows::Win32::System::Com::CLSCTX_ALL;
use windows::Win32::UI::Shell::SHLoadIndirectString;
use windows::core::{GUID, HSTRING, Interface, Result};

use super::devices::default;
use crate::os::windows::com::take;
use crate::process::{self, image_path};

/// One sound session. All the sessions of one app have the same id.
pub(super) struct Session {
    pub(super) id: String,
    /// The name of the app, as `App::name` describes it.
    pub(super) name: String,
    /// The kernel path of the executable. `None` for System sounds.
    pub(super) path: Option<String>,
    pub(super) control: IAudioSessionControl2,
}

/// All sessions on `device` that have not ended, each with the id of its app. The Windows volume
/// mixer shows each group of sessions as one item. Some apps open more than one group, for
/// example Discord, with one for its window and one for calls. Here, the groups of one executable
/// with the same name are one app, because nobody can tell them apart.
pub(super) unsafe fn sessions(device: &IMMDevice) -> Result<Vec<Session>> {
    unsafe {
        let manager: IAudioSessionManager2 = device.Activate(CLSCTX_ALL, None)?;
        let all = manager.GetSessionEnumerator()?;
        let mut sessions = Vec::new();
        for i in 0..all.GetCount()? {
            let control: IAudioSessionControl2 = all.GetSession(i)?.cast()?;
            if control.GetState()? == AudioSessionStateExpired {
                continue;
            }
            let path = if control.IsSystemSoundsSession() == S_OK {
                None
            } else {
                // Without a path, the process has exited, so the session ends soon.
                let Some(path) = image_path(control.GetProcessId()? as usize) else { continue };
                Some(path)
            };
            let given = take(control.GetDisplayName()?)?.and_then(|name| indirect(&name));
            let name =
                given.or_else(|| path.as_deref().map(process::display_name)).unwrap_or_default();
            let group = control.GetGroupingParam()?;
            // Each session without a group gets the id of its process.
            let id = if group == GUID::zeroed() {
                format!("process {}", control.GetProcessId().unwrap_or_default())
            } else {
                format!("{group:?}")
            };
            sessions.push(Session { id, name, path, control });
        }
        let mut apps = HashMap::new();
        for session in &mut sessions {
            session.id = app_id(&mut apps, &session.id, session.path.as_deref(), &session.name);
        }
        Ok(sessions)
    }
}

/// The id of the app that `group` belongs to. The first session of a group decides it, so a group
/// always stays together. `apps` holds the ids found so far, by group.
fn app_id(
    apps: &mut HashMap<String, String>,
    group: &str,
    path: Option<&str>,
    name: &str,
) -> String {
    let id = || path.map_or_else(|| group.to_owned(), |path| format!("{path}|{name}"));
    apps.entry(group.to_owned()).or_insert_with(id).clone()
}

/// The name that an app gave its session, or `None` if it gave none. If the name points to the
/// resources of a file, for example `@%SystemRoot%\System32\AudioSrv.Dll,-202`, the text comes
/// from that file.
fn indirect(name: &str) -> Option<String> {
    let name = name.trim();
    if !name.starts_with('@') {
        return (!name.is_empty()).then(|| name.to_owned());
    }
    let mut text = [0u16; 512];
    unsafe { SHLoadIndirectString(&HSTRING::from(name), &mut text, None).ok()? };
    let length = text.iter().position(|&c| c == 0).unwrap_or(text.len());
    Some(String::from_utf16_lossy(&text[..length])).filter(|text| !text.is_empty())
}

pub(super) unsafe fn app_sessions(
    devices: &IMMDeviceEnumerator,
    id: &str,
) -> Result<Vec<IAudioSessionControl2>> {
    unsafe {
        let Some(output) = default(devices, eRender, eConsole) else { return Ok(Vec::new()) };
        let sessions = sessions(&output)?.into_iter();
        Ok(sessions.filter(|session| session.id == id).map(|session| session.control).collect())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_names_from_resources() {
        assert_eq!(indirect("  Zen  ").as_deref(), Some("Zen"));
        assert_eq!(indirect(""), None);
        let system = indirect(r"@%SystemRoot%\System32\AudioSrv.Dll,-202");
        assert!(system.is_some_and(|name| !name.starts_with('@')));
    }

    #[test]
    fn joins_the_groups_of_one_app() {
        let mut apps = HashMap::new();
        let mut id = |group, path, name| app_id(&mut apps, group, path, name);
        let discord = id("window", Some("Discord.exe"), "Discord");
        assert_eq!(id("calls", Some("Discord.exe"), "Discord"), discord);
        // One program can host several apps, each with its own name.
        assert_ne!(id("game", Some("javaw.exe"), "Game"), id("tool", Some("javaw.exe"), "Tool"));
        // A group stays together when its programs differ.
        assert_eq!(id("window", Some("Helper.exe"), "Helper"), discord);
        assert_eq!(id("system", None, "System Sounds"), "system");
    }
}
