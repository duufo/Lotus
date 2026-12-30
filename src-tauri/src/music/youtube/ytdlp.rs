use super::*;
use tokio::process::Command;

fn executable() -> Result<PathBuf> {
    let bin = std::env::current_exe()
        .map_err(|e| e.to_string())?
        .with_file_name("bin")
        .join("yt-dlp.exe");
    std::env::var_os("YTDLP_PATH")
        .map(PathBuf::from)
        .into_iter()
        .chain([bin])
        .find(|p| p.is_absolute() && p.is_file())
        .ok_or_else(|| "Не найден bin/yt-dlp.exe".into())
}

// Only request metadata or a direct URL. The native relay owns all audio requests.
async fn run(connection: &Connection, args: &[&str], target: &str) -> Result<String> {
    let mut cmd = Command::new(executable()?);
    #[cfg(windows)]
    cmd.creation_flags(0x08000000);
    cmd.kill_on_drop(true).args([
        "--ignore-config",
        "--no-cache-dir",
        "--no-warnings",
        "--simulate",
        "--encoding",
        "utf-8",
        "--socket-timeout",
        "7",
        "--retries",
        "1",
        "--extractor-retries",
        "1",
    ]);
    if let Some(proxy) = &connection.proxy {
        cmd.arg("--proxy").arg(proxy);
    }
    let output = tokio::time::timeout(
        Duration::from_secs(18),
        cmd.args(args).arg("--").arg(target).output(),
    )
    .await
    .map_err(|_| "Таймаут yt-dlp")?
    .map_err(|e| e.to_string())?;
    if !output.status.success() {
        return Err("yt-dlp не получил ответ YouTube".into());
    }
    String::from_utf8(output.stdout).map_err(|_| "Некорректный ответ yt-dlp".into())
}

fn from_entry(mut row: Value) -> Option<Value> {
    let duration = row["duration"].as_f64()?.round() as u64;
    row["duration"] = json!(duration);
    let artist = row["channel"]
        .as_str()
        .or_else(|| row["uploader"].as_str())?;
    track(&row, text(&row, "id"), artist, "duration")
}

pub(super) async fn search(connection: &Connection, q: &str) -> Result<Vec<Value>> {
    let output = run(
        connection,
        &["--flat-playlist", "--dump-json"],
        &format!("ytsearch10:{q}"),
    )
    .await?;
    Ok(output
        .lines()
        .filter_map(|s| serde_json::from_str(s).ok())
        .filter_map(from_entry)
        .collect())
}

pub(super) async fn resolve(
    connection: &Connection,
    id: &str,
    quality: &str,
) -> Result<(Source, &'static str)> {
    if !video_id(id) {
        return Err("Некорректный ID YouTube".into());
    }
    let format = match quality {
        "low" => "bestaudio[protocol=https][abr<=80]/worstaudio[protocol=https]",
        "medium" => "bestaudio[protocol=https][abr<=135]/bestaudio[protocol=https]",
        _ => "bestaudio[protocol=https]",
    };
    let url = direct(connection, id, format).await?;
    if !probe(connection, &url).await {
        return Err("YouTube не отдал аудио".into());
    }
    Ok((
        YoutubeStream::source(connection, id, url),
        "YouTube / yt-dlp",
    ))
}

pub(super) async fn direct(connection: &Connection, id: &str, format: &str) -> Result<Url> {
    let output = run(
        connection,
        &["--no-playlist", "-f", format, "--get-url"],
        &format!("https://www.youtube.com/watch?v={id}"),
    )
    .await?;
    let url = Url::parse(output.trim()).map_err(|_| "Отсутствует URL аудио YouTube")?;
    if !google_audio(&url) {
        return Err("YouTube не отдал аудио".into());
    }
    Ok(url)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn prefer_full_track_to_loop() {
        let rows = [
            json!({"id":"s-C_KQkiiMI","title":"Minecraft C418 - Key | 1 Hour","duration":3646.0,"channel":"Looped"}),
            json!({"id":"6wv84OUmnwg","title":"Minecraft Volume Alpha - 1 - Key","duration":65.0,"channel":"C418"}),
        ];
        let entries: Vec<_> = rows.into_iter().filter_map(from_entry).collect();
        let wanted = json!({"artist":"C418","title":"Key","duration":65});
        let found = ranked(&wanted, &entries);
        assert_eq!(found.len(), 1);
        assert_eq!(found[0]["id"], "yt:6wv84OUmnwg");
    }
}

pub(crate) async fn import_playlist(connection: &Connection, raw: &str) -> Result<Value> {
    let url = Url::parse(raw.trim()).map_err(|_| "Проверьте ссылку")?;
    let host = url
        .host_str()
        .unwrap_or_default()
        .trim_start_matches("www.");
    let sc = host == "soundcloud.com";
    if url.scheme() != "https"
        || url.port().is_some()
        || !url.username().is_empty()
        || url.password().is_some()
        || !(sc
            || matches!(
                host,
                "youtube.com" | "music.youtube.com" | "youtu.be" | "m.youtube.com"
            ))
    {
        return Err("Нужна HTTPS-ссылка YouTube или SoundCloud".into());
    }
    let raw = run(
        connection,
        &[
            "--flat-playlist",
            "--dump-single-json",
            "--playlist-end",
            "201",
            "--ignore-errors",
        ],
        url.as_str(),
    )
    .await
    .map_err(|_| "Не удалось получить список треков. Проверьте доступность ссылки.")?;
    let data: Value = serde_json::from_str(&raw).map_err(|_| "Неверный формат ответа")?;
    let entries = data["entries"]
        .as_array()
        .map(Vec::as_slice)
        .unwrap_or_else(|| std::slice::from_ref(&data));
    let tracks:Vec<Value> = entries.iter().take(200).filter_map(|row| {
        if !sc { return from_entry(row.clone()); }
        let id = row["id"].as_str()?.parse::<u64>().ok()?;
        let title = row["title"].as_str()?;
        let artist = row["uploader"].as_str().unwrap_or("SoundCloud");
        Some(json!({"id":format!("sc:{id}"),"source":"soundcloud","title":title,"artist":artist,
            "artwork":text(row,"thumbnail"),"sourceUrl":text(row,"webpage_url"),
            "duration":row["duration"].as_f64().unwrap_or(0.).round() as u64,"addedAt":timestamp()}))
    }).collect();
    if tracks.is_empty() {
        return Err("Нет доступных треков".into());
    }
    let mut result = json!({"name":data["title"].as_str().unwrap_or("Импорт"),"source":if sc {"soundcloud"} else {"youtube"},"tracks":tracks});
    if tracks.len() < entries.len() {
        result["warning"] = json!("Загружены доступные треки из первых 200 позиций");
    }
    Ok(result)
}
