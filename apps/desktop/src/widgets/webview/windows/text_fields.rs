use std::hash::{BuildHasher, RandomState};
use std::sync::mpsc;

use tauri::ipc::Channel;
use tauri::{Runtime, Webview};

use crate::widgets::webview::receive;

const SCRIPT: &str = include_str!("text_fields.js");

/// Sends to `on_text_field` each time the user taps or clicks a text field of a page in
/// `webview`. It works from the next page load. Fields in a frame of the page do not count,
/// because WebView2 gives the messages of a frame to that frame only.
///
/// The script runs in the page, so the page can send messages too. Each view has a secret that
/// only its script knows. Without it, a page could take the keyboard from the app in front when
/// the user touches nothing.
pub async fn report_text_fields<R: Runtime>(
    webview: &Webview<R>,
    on_text_field: Channel<()>,
) -> Result<(), String> {
    use webview2_com::{
        AddScriptToExecuteOnDocumentCreatedCompletedHandler, WebMessageReceivedEventHandler,
        take_pwstr,
    };
    use windows::core::{Error, HSTRING, PWSTR};

    // The system gives the keys of each `RandomState` hasher at random.
    let secret = format!("{:016x}", RandomState::new().hash_one(webview.label()));
    let script = SCRIPT.replace("SECRET", &secret);
    let (done_tx, done) = mpsc::channel();
    webview
        .with_webview(move |platform| {
            let received = WebMessageReceivedEventHandler::create(Box::new(move |_, args| {
                let mut message = PWSTR::null();
                // SAFETY: a WebView2 call on the thread that runs its events. It allocates the
                // string for the caller, and `take_pwstr` frees it.
                let message = unsafe {
                    args.ok_or_else(Error::empty)?.WebMessageAsJson(&mut message)?;
                    take_pwstr(message)
                };
                if is_from_script(&message, &secret) {
                    let _ = on_text_field.send(());
                }
                Ok(())
            }));
            let failed = done_tx.clone();
            let added = AddScriptToExecuteOnDocumentCreatedCompletedHandler::create(Box::new(
                move |result, _| {
                    let _ = done_tx.send(result.map_err(|e| e.to_string()));
                    Ok(())
                },
            ));
            let mut token = 0;
            // SAFETY: WebView2 calls on the thread that runs its events, while the view is alive.
            let called = unsafe {
                platform.controller().CoreWebView2().and_then(|core| {
                    core.add_WebMessageReceived(&received, &mut token)?;
                    core.AddScriptToExecuteOnDocumentCreated(&HSTRING::from(script), &added)
                })
            };
            if let Err(e) = called {
                let _ = failed.send(Err(e.to_string()));
            }
        })
        .map_err(|e| e.to_string())?;
    receive(done).await?
}

/// Tells if `message`, in JSON, is the message that the script with `secret` sends.
fn is_from_script(message: &str, secret: &str) -> bool {
    serde_json::from_str::<serde_json::Value>(message)
        .is_ok_and(|message| message["textField"] == secret)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_the_script_can_report_a_text_field() {
        assert!(is_from_script(r#"{"textField":"5ec4e7"}"#, "5ec4e7"));
        for message in
            [r#"{"textField":"SECRET"}"#, r#"{"textField":null}"#, r#""5ec4e7""#, "[]", ""]
        {
            assert!(!is_from_script(message, "5ec4e7"), "{message}");
        }
    }

    #[test]
    fn the_script_takes_the_secret_once() {
        assert_eq!(SCRIPT.matches("SECRET").count(), 1);
    }
}
