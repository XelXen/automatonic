//! Automatonic in a window of its own. Everything that happens in the drop happens in the
//! same page that browsers show. This program gives it a home: a window that remembers its
//! place, a folder for pictures, and a moment to write everything down before it closes.
//!
//! The page learns about that from `shell.js`, which runs before anything else in it.

#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod check;
mod pictures;
mod system;

use std::thread;
use std::time::Duration;
use tauri::WebviewWindowBuilder;
use tauri::webview::NewWindowResponse;
use tauri::window::Color;
use tauri::{App, AppHandle, Manager, RunEvent, Theme, Url, Window, WindowEvent};
use tauri_plugin_window_state::StateFlags;

/// How long the page may take to write down its drop when the window closes.
const PATIENCE: Duration = Duration::from_secs(3);

fn main() {
    let mut builder = tauri::Builder::default();
    // A check stands on its own, whatever else is open and wherever that was put.
    if check::wanted().is_none() {
        let place = StateFlags::SIZE
            | StateFlags::POSITION
            | StateFlags::MAXIMIZED
            | StateFlags::FULLSCREEN;
        let window_state = tauri_plugin_window_state::Builder::new().with_state_flags(place);
        builder = builder
            // Two windows would write over each other's drop, so the first one comes forward.
            .plugin(tauri_plugin_single_instance::init(|app, _, _| come_forward(app)))
            .plugin(window_state.build());
    }
    builder
        .invoke_handler(tauri::generate_handler![
            fill_screen,
            match_paper,
            pictures::keep_picture,
            leave,
            check::report,
        ])
        .setup(|app| Ok(open(app)?))
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                api.prevent_close();
                say_goodbye(window.app_handle());
            }
        })
        .build(tauri::generate_context!())
        .expect("the app should start")
        .run(|app, event| {
            // Quitting from a menu does not close the window first. With a code it is us.
            if let RunEvent::ExitRequested { api, code: None, .. } = event {
                api.prevent_exit();
                say_goodbye(app);
            }
        });
}

fn open(app: &App) -> tauri::Result<()> {
    let config = &app.config().app.windows[0];
    let builder = WebviewWindowBuilder::from_config(app, config)?
        .initialization_script(include_str!("shell.js"))
        .on_navigation(|url| {
            let ours = is_ours(url);
            if !ours {
                show_outside(url);
            }
            ours
        })
        .on_new_window(|url, _| {
            show_outside(&url);
            NewWindowResponse::Deny
        });
    #[cfg(windows)]
    let builder = builder.additional_browser_args(&system::browser_args());
    let builder = if let Some(folder) = check::wanted() {
        check::begin(app.handle(), folder);
        builder.initialization_script(check::SCRIPT).incognito(true)
    } else {
        builder
    };
    let window = builder.build()?;
    if let Some(paper) = config.background_color {
        system::colour_title_bar(&window.as_ref().window(), paper);
    }
    Ok(())
}

/// The game itself, or the server that it comes from during development.
fn is_ours(url: &Url) -> bool {
    matches!(url.host_str(), Some("tauri.localhost" | "localhost"))
}

/// Links belong into a browser, not into the window of the game.
fn show_outside(url: &Url) {
    if matches!(url.scheme(), "http" | "https") {
        let _ = tauri_plugin_opener::open_url(url, None::<&str>);
    }
}

fn come_forward(app: &AppHandle) {
    for window in app.webview_windows().values() {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
}

/// The window is gone at once, but the program stays until the page has saved its drop.
fn say_goodbye(app: &AppHandle) {
    for window in app.webview_windows().values() {
        let _ = window.hide();
        let _ = window.eval("window.shell.goodbye()");
    }
    let app = app.clone();
    thread::spawn(move || {
        thread::sleep(PATIENCE);
        app.exit(0);
    });
}

/// The page has nothing left to do.
#[tauri::command]
fn leave(app: AppHandle) {
    app.exit(0);
}

/// Fill the whole screen, or stop doing so. Without a wish it is the other way round.
#[tauri::command]
fn fill_screen(window: Window, on: Option<bool>) -> Result<bool, tauri::Error> {
    let on = match on {
        Some(on) => on,
        None => !window.is_fullscreen()?,
    };
    window.set_fullscreen(on)?;
    Ok(on)
}

/// The title bar is made of the same paper as everything below it.
#[tauri::command]
fn match_paper(window: Window, colour: Color) -> Result<(), tauri::Error> {
    let Color(red, green, blue, _) = colour;
    let dark = u32::from(red) + u32::from(green) + u32::from(blue) < 3 * 128;
    let theme = if dark { Theme::Dark } else { Theme::Light };
    if window.theme()? != theme {
        window.set_theme(Some(theme))?;
    }
    system::colour_title_bar(&window, colour);
    Ok(())
}
