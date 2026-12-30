use base64::{engine::general_purpose::STANDARD, Engine};
use tokio::io::AsyncReadExt;

async fn pick(
    title: &str,
    kind: &str,
    formats: &[&str],
    mb: u64,
) -> Result<Option<String>, String> {
    let Some(file) = rfd::AsyncFileDialog::new()
        .set_title(title)
        .add_filter(kind, formats)
        .pick_file()
        .await
    else {
        return Ok(None);
    };
    let ext = file
        .path()
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
        .to_ascii_lowercase();
    if !formats.contains(&ext.as_str()) {
        return Err("Неподдерживаемый формат файла".into());
    }
    let ext = if ext == "jpg" { "jpeg" } else { &ext };
    let max = mb * 1024 * 1024;
    let mut bytes = Vec::new();
    tokio::fs::File::open(file.path())
        .await
        .map_err(|e| e.to_string())?
        .take(max + 1)
        .read_to_end(&mut bytes)
        .await
        .map_err(|e| e.to_string())?;
    if bytes.len() as u64 > max {
        return Err(format!("Выберите файл до {mb} МБ"));
    }
    let mut result = format!("data:{kind}/{ext};base64,");
    STANDARD.encode_string(bytes, &mut result);
    Ok(Some(result))
}

#[tauri::command]
pub async fn pick_image() -> Result<Option<String>, String> {
    pick(
        "Выберите изображение",
        "image",
        &["png", "jpg", "jpeg", "webp", "gif"],
        6,
    )
    .await
}

#[tauri::command]
pub async fn pick_font() -> Result<Option<String>, String> {
    pick(
        "Выберите шрифт",
        "font",
        &["ttf", "otf", "woff", "woff2"],
        8,
    )
    .await
}

#[tauri::command]
pub async fn collectible(app: tauri::AppHandle, file: String) -> Result<tauri::ipc::Response, String> {
    use tauri::Manager;
    let (id, ext) = file.split_once('.').ok_or("Invalid asset")?;
    if id.len() != 20 || !id.bytes().all(|b| b.is_ascii_hexdigit()) || !matches!(ext, "png" | "webm") {
        return Err("Invalid asset".into());
    }
    let dir = app.path().resource_dir().map_err(|e| e.to_string())?;
    let bytes = tokio::fs::read(dir.join("collectibles").join(file))
        .await
        .map_err(|e| e.to_string())?;
    Ok(tauri::ipc::Response::new(bytes))
}
