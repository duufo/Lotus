use serde::Serialize;
use serde_json::{json, Value};
use sha1::{Digest, Sha1};
use std::path::{Path, PathBuf};

pub struct Location(pub PathBuf);

#[derive(Default, Serialize)]
pub struct Size {
    files: u64,
    bytes: u64,
}

// An ISO media segment without its initialization box cannot be played standalone.
pub(crate) fn playable(path: &Path) -> bool {
    use std::io::Read;
    let Ok(mut file) = std::fs::File::open(path) else {
        return false;
    };
    if !file.metadata().is_ok_and(|m| m.is_file() && m.len() > 1024) {
        return false;
    }
    let mut header = [0u8; 8];
    file.read_exact(&mut header).is_ok()
        && !matches!(&header[4..], b"styp" | b"moof" | b"mdat" | b"sidx")
}
pub(crate) async fn valid_audio(path: &Path) -> bool {
    let path = path.to_owned();
    tauri::async_runtime::spawn_blocking(move || playable(&path))
        .await
        .unwrap_or(false)
}
#[test]
fn rejects_bare_segments() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("test.audio");
    for (box_id, expected) in [(b"styp", false), (b"moof", false), (b"ftyp", true)] {
        let mut bytes = [0u8; 2048];
        bytes[4..8].copy_from_slice(box_id);
        std::fs::write(&path, bytes).unwrap();
        assert_eq!(playable(&path), expected);
    }
}
fn size(path: &Path) -> Size {
    let mut total = Size::default();
    let Ok(items) = path.read_dir() else {
        return total;
    };
    for entry in items.flatten() {
        let Ok(kind) = entry.file_type() else {
            continue;
        };
        if kind.is_dir() {
            let child = size(&entry.path());
            total.files += child.files;
            total.bytes += child.bytes;
        } else if kind.is_file() {
            if entry
                .path()
                .extension()
                .is_none_or(|ext| ext != "recording")
            {
                total.files += 1;
            }
            total.bytes += entry.metadata().map(|m| m.len()).unwrap_or(0);
        }
    }
    total
}

#[tauri::command]
pub async fn cache_info(dir: tauri::State<'_, Location>) -> Result<Size, String> {
    let folder = dir.0.join("audio-cache");
    tauri::async_runtime::spawn_blocking(move || size(&folder))
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn cached_ids(
    dir: tauri::State<'_, Location>,
    ids: Vec<String>,
) -> Result<Vec<String>, String> {
    let folder = dir.0.join("audio-cache");
    tauri::async_runtime::spawn_blocking(move || {
        ids.into_iter()
            .filter(|id| {
                let filename = format!("{:x}.audio", Sha1::digest(id.as_bytes()));
                playable(&folder.join(filename))
            })
            .collect::<Vec<_>>()
    })
    .await
    .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn storage_info(dir: tauri::State<'_, Location>) -> Result<Value, String> {
    let root = dir.0.clone();
    tauri::async_runtime::spawn_blocking(move || {
        let cache_dir = root.join("audio-cache");
        let all = size(&root);
        let cache = size(&cache_dir);
        let downloads = size(&root.join("downloads"));
        let artwork = size(&root.join("artwork"));
        let other = Size {
            files: all
                .files
                .saturating_sub(cache.files + downloads.files + artwork.files),
            bytes: all
                .bytes
                .saturating_sub(cache.bytes + downloads.bytes + artwork.bytes),
        };
        json!({"userData":root,"cacheDir":cache_dir,"cache":cache,"downloads":downloads,
               "artwork":artwork,"other":other,"total":all.bytes,"disk":disk_space(&root)})
    })
    .await
    .map_err(|e| e.to_string())
}

#[cfg(windows)]
fn disk_space(root: &Path) -> Option<Value> {
    use std::os::windows::ffi::OsStrExt;
    #[link(name = "kernel32")]
    extern "system" {
        fn GetDiskFreeSpaceExW(
            path: *const u16,
            available: *mut u64,
            capacity: *mut u64,
            free: *mut u64,
        ) -> i32;
    }
    let path: Vec<u16> = root.as_os_str().encode_wide().chain(Some(0)).collect();
    let (mut available, mut capacity) = (0, 0);
    // The UTF-16 path is NUL terminated and both output buffers live through this call.
    let ok = unsafe {
        GetDiskFreeSpaceExW(
            path.as_ptr(),
            &mut available,
            &mut capacity,
            std::ptr::null_mut(),
        )
    };
    (ok != 0).then(|| json!({"available":available,"capacity":capacity}))
}

#[cfg(not(windows))]
fn disk_space(_: &Path) -> Option<Value> {
    None
}

#[tauri::command]
pub async fn clear_cache(dir: tauri::State<'_, Location>) -> Result<Size, String> {
    let folder = dir.0.join("audio-cache");
    tauri::async_runtime::spawn_blocking(move || {
        let entries = match folder.read_dir() {
            Ok(items) => items,
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(Size::default()),
            Err(e) => return Err(e.to_string()),
        };
        let mut failed = 0;
        for entry in entries {
            let entry = entry.map_err(|e| e.to_string())?;
            let name = entry.file_name();
            let Some(id) = name.to_str().and_then(|n| {
                n.strip_suffix(".audio")
                    .or_else(|| n.strip_suffix(".recording"))
            }) else {
                continue;
            };
            if id.len() == 40
                && id.bytes().all(|b| b.is_ascii_hexdigit())
                && entry.file_type().is_ok_and(|t| t.is_file())
                && std::fs::remove_file(entry.path()).is_err()
            {
                failed += 1;
            }
        }
        if failed > 0 {
            return Err(format!("Не удалось удалить файлов: {failed}"));
        }
        Ok(size(&folder))
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub fn open_app_folder(dir: tauri::State<'_, Location>, target: String) -> Result<(), String> {
    let path = match target.as_str() {
        "cache" => dir.0.join("audio-cache"),
        "logs" => dir.0.join("logs"),
        "userData" => dir.0.clone(),
        _ => return Err("Неизвестная папка".into()),
    };
    std::fs::create_dir_all(&path).map_err(|e| e.to_string())?;
    let program = if cfg!(windows) {
        "explorer.exe"
    } else if cfg!(target_os = "macos") {
        "open"
    } else {
        "xdg-open"
    };
    std::process::Command::new(program)
        .arg(path)
        .spawn()
        .map(|_| ())
        .map_err(|e| e.to_string())
}
