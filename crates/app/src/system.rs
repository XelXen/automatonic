//! What the window needs from the system and Tauri does not offer.

#[cfg(windows)]
pub use windows::*;

#[cfg(windows)]
mod windows {
    use std::ffi::c_void;
    use tauri::window::Color;

    // Two small calls, declared by hand, because a dependency would be much longer.
    #[link(name = "dwmapi")]
    unsafe extern "system" {
        fn DwmSetWindowAttribute(
            window: *mut c_void,
            attribute: u32,
            value: *const c_void,
            size: u32,
        ) -> i32;
    }
    #[link(name = "kernel32")]
    unsafe extern "system" {
        fn GetSystemPowerStatus(status: *mut PowerStatus) -> i32;
    }

    const CAPTION_COLOUR: u32 = 35;
    const TEXT_COLOUR: u32 = 36;

    #[repr(C)]
    #[derive(Default)]
    struct PowerStatus {
        /// 0 on battery, 1 when plugged in, 255 if Windows does not know.
        plugged_in: u8,
        battery: u8,
        battery_percent: u8,
        saver: u8,
        seconds_left: u32,
        seconds_when_full: u32,
    }

    /// Colours the title bar on Windows 11. Older ones ignore it. The name of the game stands
    /// right below, so the title is written in the colour of the paper.
    pub fn colour_title_bar(window: &tauri::Window, Color(red, green, blue, _): Color) {
        let Ok(handle) = window.hwnd() else { return };
        let colour = u32::from_le_bytes([red, green, blue, 0]);
        for attribute in [CAPTION_COLOUR, TEXT_COLOUR] {
            // SAFETY: the window is alive, and the value is as large as we say.
            unsafe {
                DwmSetWindowAttribute(handle.0, attribute, (&raw const colour).cast(), 4);
            }
        }
    }

    fn on_battery() -> bool {
        let mut status = PowerStatus::default();
        // SAFETY: the structure is laid out as Windows describes it.
        let known = unsafe { GetSystemPowerStatus(&mut status) } != 0;
        known && status.plugged_in == 0
    }

    /// Settings for the browser engine: what wry would have asked for, no way out, and the
    /// strong graphics chip. Not on battery, though. This is a game that people leave running.
    pub fn browser_args() -> String {
        let mut args = vec![
            "--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection",
            "--autoplay-policy=no-user-gesture-required",
            // The game talks to nobody, but WebView2 would call Microsoft at every start, look
            // for a proxy, and try out name servers. So it may not find any address, except
            // for the server of `npm run app`.
            "--no-proxy-server",
            "--host-resolver-rules=\"MAP * ~NOTFOUND, EXCLUDE localhost\"",
            "--disable-background-networking",
        ];
        if !on_battery() {
            args.push("--force_high_performance_gpu");
        }
        args.join(" ")
    }
}

/// Where the title bar cannot have a colour of its own, the window behind it can.
#[cfg(not(windows))]
pub fn colour_title_bar(window: &tauri::Window, colour: tauri::window::Color) {
    let _ = window.set_background_color(Some(colour));
}
