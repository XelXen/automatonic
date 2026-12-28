//! Pictures of the drop go to where people keep their pictures.

use std::fs;
use std::path::{Path, PathBuf};
use tauri::ipc::{InvokeBody, Request};
use tauri::{AppHandle, Manager};

const ALBUM: &str = "Automatonic";

/// Expects the picture as the body and its name, without an ending, as a header. Tells
/// where it is now, starting with the folder that holds everybody's pictures.
#[tauri::command(async)]
pub fn keep_picture(app: AppHandle, request: Request<'_>) -> Result<String, String> {
    let InvokeBody::Raw(picture) = request.body() else {
        return Err("there is no picture".into());
    };
    let name = request.headers().get("name").and_then(|n| n.to_str().ok());
    let place = || -> Result<PathBuf, Box<dyn std::error::Error>> {
        let pictures = app.path().picture_dir()?;
        let album = pictures.join(ALBUM);
        fs::create_dir_all(&album)?;
        let place = free_place(&album, &tidy(name.unwrap_or_default()));
        fs::write(&place, picture)?;
        let shelf = pictures.parent().unwrap_or(&pictures);
        Ok(place.strip_prefix(shelf).unwrap_or(&place).to_path_buf())
    };
    match place() {
        Ok(place) => Ok(place.display().to_string()),
        Err(error) => Err(error.to_string()),
    }
}

/// Only what every file system likes, and nothing that leads to another folder.
fn tidy(name: &str) -> String {
    let safe = |c: &char| c.is_ascii_alphanumeric() || *c == '-';
    let name: String = name.chars().filter(safe).take(80).collect();
    if name.is_empty() { "drop".into() } else { name }
}

/// Nobody's earlier picture gets lost.
fn free_place(album: &Path, name: &str) -> PathBuf {
    let first = album.join(format!("{name}.png"));
    let others = (2..).map(|n| album.join(format!("{name}-{n}.png")));
    std::iter::once(first).chain(others).find(|place| !place.exists()).unwrap()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn names_stay_in_the_album() {
        assert_eq!(tidy("deep-winter-6"), "deep-winter-6");
        assert_eq!(tidy("../../Windows\\x.exe"), "Windowsxexe");
        assert_eq!(tidy("…"), "drop");
        assert!(tidy(&"a".repeat(500)).len() <= 80);
    }

    #[test]
    fn earlier_pictures_survive() {
        let album = std::env::temp_dir().join(format!("automatonic-{}", std::process::id()));
        fs::create_dir_all(&album).unwrap();
        for expected in ["drop.png", "drop-2.png", "drop-3.png"] {
            let place = free_place(&album, "drop");
            assert_eq!(place, album.join(expected));
            fs::write(place, "").unwrap();
        }
        fs::remove_dir_all(album).unwrap();
    }
}
