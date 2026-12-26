//! The programs with a window on the screen. The Edge can turn to a page when a program opens,
//! and Settings lists the open programs to pick from. A program is known by the file name of its
//! executable, so it stays the same after an update that moves it.
//!
//! The system calls this code when another window comes to the front, so nothing polls to find a
//! program that opens. This code only asks the system for names. It does not open the processes,
//! so games with an anti-cheat do not notice it.

#[cfg_attr(windows, path = "windows.rs")]
#[cfg_attr(target_os = "linux", path = "linux.rs")]
#[cfg_attr(target_os = "macos", path = "macos.rs")]
mod native;

use std::collections::HashSet;

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, Webview};

use crate::blocking;
use crate::changes::Listeners;
use crate::process::{display_name, file_name, image_path};

/// The event to the watching windows, with the `Running` program that came to the front.
const EVENT: &str = "open-programs:front";

static LISTENERS: Listeners = Listeners::new();

/// A program that the user can pick.
#[derive(Debug, PartialEq, Serialize)]
pub struct Program {
    /// The file name of the executable in lower case, for example `wow.exe`.
    file: String,
    /// The name that people know it by, for example `World of Warcraft`.
    name: String,
}

/// One process of a program.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Running {
    pid: u32,
    /// As in `Program`.
    file: String,
}

/// Starts or stops the watch of the calling window. A start sends the program in front at once,
/// also when the watch already runs. The windows of this app never count.
#[tauri::command]
pub fn open_programs_watch(app: AppHandle, webview: Webview, on: bool) -> Result<(), String> {
    LISTENERS.update(webview.label(), on, |_, after| {
        if on || !after { native::set(app, after) } else { Ok(()) }
    })
}

/// Removes the window `label` from the watch when the window closes.
pub fn leave(app: &AppHandle, label: &str) {
    LISTENERS.update(label, false, |before, after| {
        if before
            && !after
            && let Err(error) = native::set(app.clone(), false)
        {
            eprintln!("could not stop the watch of the open programs: {error}");
        }
    });
}

/// The programs that have a window now, by name.
#[tauri::command]
pub async fn open_programs_list() -> Result<Vec<Program>, String> {
    // The names come from the files of the programs, so read them off the main thread.
    blocking::run(|| {
        let paths = native::window_owners().into_iter().filter_map(|pid| image_path(pid as usize));
        Ok(programs(paths, display_name))
    })
    .await
}

/// The processes that have a window now, the last used one first. A window that starts to watch
/// reads them once, because the events only tell of the programs that come to the front later.
#[tauri::command]
pub fn open_programs_windows() -> Vec<Running> {
    let mut seen = HashSet::new();
    native::window_owners()
        .into_iter()
        .filter(|&pid| seen.insert(pid))
        .filter_map(|pid| Some(Running { pid, file: file_of(&image_path(pid as usize)?) }))
        .collect()
}

/// The ones of `programs` that still run.
#[tauri::command]
pub fn open_programs_running(programs: Vec<Running>) -> Vec<Running> {
    still_running(programs, |pid| image_path(pid as usize))
}

/// The ones of `programs` whose process still has the same file. The system can give the id of a
/// closed process to a new one.
fn still_running(programs: Vec<Running>, path: impl Fn(u32) -> Option<String>) -> Vec<Running> {
    let same = |program: &Running| path(program.pid).is_some_and(|p| file_of(&p) == program.file);
    programs.into_iter().filter(same).collect()
}

fn file_of(path: &str) -> String {
    file_name(path).to_lowercase()
}

/// One program for each executable in `paths`, sorted by name.
fn programs(paths: impl Iterator<Item = String>, name: impl Fn(&str) -> String) -> Vec<Program> {
    let mut seen = HashSet::new();
    let mut programs: Vec<_> = paths
        .filter_map(|path| {
            let file = file_of(&path);
            seen.insert(file.clone()).then(|| Program { file, name: name(&path) })
        })
        .collect();
    programs.sort_by_cached_key(|program| program.name.to_lowercase());
    programs
}

/// Tells the watching windows that a window of process `pid` came to the front.
fn send(app: &AppHandle, pid: u32) {
    if pid == 0 || pid == std::process::id() {
        return;
    }
    if let Some(path) = image_path(pid as usize)
        && let Err(error) = app.emit(EVENT, Running { pid, file: file_of(&path) })
    {
        eprintln!("could not send the program in front: {error}");
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn lists_each_program_once_by_name() {
        let paths = [r"\Device\X\Wow.exe", r"\Device\X\JPTrad.exe", r"\Device\Y\WOW.EXE"];
        let list = programs(paths.map(String::from).into_iter(), |path| {
            if path.contains("JP") { "jp trad" } else { "World of Warcraft" }.into()
        });
        let program = |file: &str, name: &str| Program { file: file.into(), name: name.into() };
        assert_eq!(
            list,
            [program("jptrad.exe", "jp trad"), program("wow.exe", "World of Warcraft")]
        );
    }

    #[test]
    fn a_process_runs_only_with_its_own_file() {
        let program = |pid, file: &str| Running { pid, file: file.into() };
        let path = |pid| (pid == 1).then(|| r"\Device\X\Wow.exe".to_owned());
        let (open, reused, gone) =
            (program(1, "wow.exe"), program(1, "jptrad.exe"), program(2, "wow.exe"));
        assert_eq!(still_running(vec![reused, open.clone(), gone], path), [open]);
    }
}
