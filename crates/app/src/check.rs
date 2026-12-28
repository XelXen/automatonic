//! `Automatonic --check folder` lets the finished app prove itself on machines where nobody
//! is looking. It waits until the drop lives, takes a picture of it, writes down what it saw,
//! and ends with 0 if all is well. Every release has to pass this on every system.
//!
//! Nothing of it stays: the drop is a new one, and it is not saved. The game may be open at the
//! same time.

use std::path::PathBuf;
use std::time::Duration;
use std::{env, fs, thread};
use tauri::ipc::{InvokeBody, Request};
use tauri::{AppHandle, Manager};

pub const SCRIPT: &str = include_str!("check.js");
/// Software rendering on a busy server takes its time.
const PATIENCE: Duration = Duration::from_secs(150);

struct Folder(PathBuf);

/// Where to put the report, if somebody wants one.
pub fn wanted() -> Option<PathBuf> {
    let mut args = env::args_os().skip(1);
    if args.next()? != "--check" {
        return None;
    }
    Some(args.next().unwrap_or_else(|| "check".into()).into())
}

pub fn begin(app: &AppHandle, folder: PathBuf) {
    app.manage(Folder(folder));
    let app = app.clone();
    thread::spawn(move || {
        thread::sleep(PATIENCE);
        app.exit(2);
    });
}

/// The page tells what it saw: a picture as the body, facts as headers.
#[tauri::command(async)]
pub fn report(app: AppHandle, request: Request<'_>) -> Result<(), String> {
    let folder = app.try_state::<Folder>().ok_or("nobody asked")?;
    let header = |name| {
        let value = request.headers().get(name);
        value.and_then(|v| v.to_str().ok()).unwrap_or_default()
    };
    let written = || {
        fs::create_dir_all(&folder.0)?;
        fs::write(folder.0.join("report.json"), header("facts"))?;
        match request.body() {
            InvokeBody::Raw(picture) => fs::write(folder.0.join("picture.png"), picture),
            InvokeBody::Json(_) => Ok(()),
        }
    };
    let result: std::io::Result<()> = written();
    let fine = result.is_ok() && header("fine") == "yes";
    app.exit(i32::from(!fine));
    result.map_err(|error| error.to_string())
}
