use crate::{
    network::Connection,
    relay::{Relay, Source},
    storage_info::Location,
    Shared,
};
use reqwest::{Client, Url};
use serde_json::{json, Value};
use sha1::{Digest, Sha1};
use std::{
    path::PathBuf,
    time::{Duration, SystemTime, UNIX_EPOCH},
};
use tauri::State;
use tokio::io::AsyncWriteExt;

type Result<T> = std::result::Result<T, String>;
mod session;
pub use session::Session;
type Stream = (Source, &'static str, String);

pub fn client(state: &Shared) -> Result<Connection> {
    Ok(session(state)?.http)
}
fn session(state: &Shared) -> Result<Session> {
    state
        .http
        .lock()
        .map_err(|e| e.to_string())?
        .clone()
        .ok_or_else(|| "Проверь настройки подключения".into())
}

pub async fn fetch(http: &Client, url: &str, query: &[(&str, &str)]) -> Result<Value> {
    http.get(url)
        .query(query)
        .timeout(Duration::from_secs(14))
        .send()
        .await
        .and_then(|r| r.error_for_status())
        .map_err(|e| e.without_url().to_string())?
        .json()
        .await
        .map_err(|e| e.without_url().to_string())
}

mod charts;
mod metadata;
mod related;
mod soundcloud;
mod youtube;
#[tauri::command]
pub async fn beta_import(state: State<'_, Shared>, url: String) -> Result<Value> {
    youtube::import_playlist(&client(&state)?, &url).await
}
pub(crate) use youtube::YoutubeStream;

const UA:&str = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

async fn page(request: reqwest::RequestBuilder) -> Result<String> {
    request
        .header("User-Agent", UA)
        .timeout(Duration::from_secs(5))
        .send()
        .await
        .and_then(|r| r.error_for_status())
        .map_err(err)?
        .text()
        .await
        .map_err(err)
}
fn err(e: reqwest::Error) -> String {
    e.without_url().to_string()
}
async fn probe(http: &Client, url: &Url) -> bool {
    let range = if url
        .host_str()
        .is_some_and(|h| h.ends_with(".googlevideo.com"))
    {
        "bytes=0-"
    } else {
        "bytes=0-2047"
    };
    let Ok(r) = http
        .get(url.clone())
        .header("Range", range)
        .header("Accept-Encoding", "identity")
        .timeout(Duration::from_secs(4))
        .send()
        .await
    else {
        return false;
    };
    let mime = r
        .headers()
        .get("content-type")
        .and_then(|v| v.to_str().ok())
        .unwrap_or("")
        .to_ascii_lowercase();
    matches!(r.status().as_u16(), 200 | 206)
        && r.content_length() != Some(0)
        && !mime.contains("mpegurl")
        && (mime.starts_with("audio/")
            || mime.starts_with("application/octet-stream")
            || mime.is_empty())
}

fn text<'a>(v: &'a Value, k: &str) -> &'a str {
    v[k].as_str().unwrap_or("")
}
fn timestamp() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis() as u64
}
fn rows(v: &Value) -> &[Value] {
    v.as_array().map(Vec::as_slice).unwrap_or(&[])
}

async fn catalog(http: &Connection, q: &str, provider: &str) -> Result<Vec<Value>> {
    let response = match provider {
        "itunes" => {
            fetch(
                http,
                "https://itunes.apple.com/search",
                &[("term", q), ("limit", "20"), ("entity", "song")],
            )
            .await?
        }
        "soundcloud" => soundcloud::search(http, q).await?,
        "youtube" => return youtube::search(http, q).await,
        "spotify" => metadata::spotify(http, q).await?,
        "yandex" => metadata::yandex(http, q).await?,
        _ => return Err(format!("Неизвестный источник {provider}")),
    };
    let list = match provider {
        "itunes" => &response["results"],
        "soundcloud" => &response["collection"],
        "spotify" => &response["tracks"]["items"],
        _ => &response,
    };
    let mut tracks = Vec::new();
    for row in rows(list).iter().take(30) {
        if row["streamable"] == false {
            continue;
        }
        let (prefix, id, title, artist, art, ms, url) = match provider {
            "itunes" => (
                "it",
                &row["trackId"],
                text(row, "trackName"),
                text(row, "artistName").to_owned(),
                text(row, "artworkUrl100").replace("100x100", "500x500"),
                &row["trackTimeMillis"],
                text(row, "trackViewUrl").to_owned(),
            ),
            "soundcloud" => (
                "sc",
                &row["id"],
                text(row, "title"),
                text(&row["user"], "username").to_owned(),
                text(row, "artwork_url").replace("-large.", "-t500x500."),
                &row["duration"],
                text(row, "permalink_url").to_owned(),
            ),
            "spotify" => (
                "spotify",
                &row["id"],
                text(row, "name"),
                text(&row["artists"][0], "name").to_owned(),
                text(&row["album"]["images"][0], "url").to_owned(),
                &row["duration_ms"],
                text(&row["external_urls"], "spotify").to_owned(),
            ),
            _ => {
                let cover = text(row, "coverUri").replace("%%", "400x400");
                let artist = rows(&row["artists"])
                    .iter()
                    .map(|a| a.as_str().unwrap_or_else(|| text(a, "name")))
                    .collect::<Vec<_>>()
                    .join(", ");
                (
                    "ym",
                    &row["id"],
                    text(row, "title"),
                    artist,
                    if cover.is_empty() || cover.starts_with("https://") {
                        cover
                    } else {
                        format!("https://{}", cover.trim_start_matches('/'))
                    },
                    &row["durationMs"],
                    format!(
                        "https://music.yandex.ru/track/{}",
                        row["id"].to_string().trim_matches('"')
                    ),
                )
            }
        };
        if id.is_null() || title.is_empty() || artist.is_empty() {
            continue;
        }
        let mut item = json!({"id":format!("{prefix}:{}",id.to_string().trim_matches('"')),
            "title":title,"artist":artist,"artwork":art,"source":provider,"sourceUrl":url,
            "duration":ms.as_u64().unwrap_or(0).saturating_add(500)/1000,"addedAt":timestamp()});
        if let Some(count) = row["playback_count"].as_u64() {
            item["plays"] = json!(count);
        }
        if provider == "soundcloud" && row["user"]["verified"].as_bool() == Some(true) {
            let profile = text(&row["user"], "permalink_url");
            if profile.starts_with("https://soundcloud.com/") {
                item["verifiedProfile"] = json!(profile);
                item["followers"] = row["user"]["followers_count"].clone();
            }
        }
        if let Some(photo) = row["user"]["avatar_url"]
            .as_str()
            .filter(|url| url.starts_with("https://"))
        {
            item["artistPhoto"] = json!(photo);
        }
        if let Some(album) = row["album"]["name"]
            .as_str()
            .or_else(|| row["collectionName"].as_str())
            .or_else(|| row["publisher_metadata"]["album_title"].as_str())
            .or_else(|| row["albums"][0]["title"].as_str())
        {
            item["album"] = json!(album);
        }
        if let Some(genre) = row["primaryGenreName"]
            .as_str()
            .or_else(|| row["genre"].as_str())
            .filter(|value| !value.trim().is_empty())
        {
            item["genre"] = json!(genre);
        }
        let ref_id = |v: &Value| {
            v.as_str()
                .map(String::from)
                .or_else(|| v.as_u64().map(|n| n.to_string()))
                .map(|s| format!("{prefix}:{s}"))
        };
        let mut credits: Vec<_> = rows(&row["artists"])
            .iter()
            .filter_map(|a| {
                let name = a.as_str().or_else(|| a["name"].as_str())?;
                Some(json!({"name":name,"id":ref_id(&a["id"])}))
            })
            .collect();
        if credits.is_empty() {
            credits.push(json!({"name":item["artist"],"id":ref_id(&row["artistId"]).or_else(||ref_id(&row["user"]["id"]))}));
        }
        item["artists"] = json!(credits);
        if let Some(album_id) = ref_id(&row["album"]["id"])
            .or_else(|| ref_id(&row["collectionId"]))
            .or_else(|| ref_id(&row["albums"][0]["id"]))
        {
            item["albumId"] = json!(album_id);
        }
        if let Some(date) = row["releaseDate"]
            .as_str()
            .or_else(|| row["album"]["release_date"].as_str())
            .or_else(|| row["release_date"].as_str())
        {
            item["releaseDate"] = json!(date);
        }
        tracks.push(item);
    }
    Ok(tracks)
}

#[tauri::command]
pub async fn trends(state: State<'_, Shared>, id: String) -> Result<Vec<Value>> {
    if id != "global" {
        return Err("Этот чарт недоступен".into());
    }
    let http = client(&state)?;
    Ok(charts::load(&http).await)
}

#[tauri::command]
pub async fn similar_artists(state: State<'_, Shared>, names: Vec<String>) -> Result<Value> {
    Ok(related::lookup(&client(&state)?.http, names).await)
}

#[tauri::command]
pub async fn cancel_search(state: State<'_, Shared>, request_id: u64) -> Result<()> {
    let route = session(&state)?;
    if let Some(cancel) = route.searches.lock().await.remove(&request_id) {
        let _ = cancel.send(());
    }
    Ok(())
}

fn fallback_catalogs(source: &str, enabled: &[String]) -> Vec<(&'static str, &'static str)> {
    let choices = match source {
        "spotify" => [("yandex", "Яндекс Музыки"), ("itunes", "iTunes")],
        "yandex" => [("itunes", "iTunes"), ("soundcloud", "SoundCloud")],
        _ => return vec![],
    };
    choices
        .into_iter()
        .filter(|(key, _)| enabled.iter().any(|s| s == key))
        .collect()
}

async fn catalog_response(
    http: &Connection,
    query: &str,
    source: &str,
    enabled: &[String],
) -> Result<Value> {
    async fn lookup(http: &Connection, q: &str, provider: &str) -> Result<Vec<Value>> {
        tokio::time::timeout(Duration::from_secs(8), catalog(http, q, provider))
            .await
            .unwrap_or_else(|_| Err("Источник долго не отвечает".to_owned()))
    }
    let primary = lookup(http, query, source).await;
    if primary.as_ref().is_ok_and(|tracks| !tracks.is_empty()) {
        return Ok(json!({"results":primary?,"errors":{}}));
    }
    // A global search already queries each provider separately.
    for (provider, label) in fallback_catalogs(source, enabled) {
        if let Ok(tracks) = lookup(http, query, provider).await {
            if tracks.is_empty() {
                continue;
            }
            let reason = primary
                .as_ref()
                .err()
                .map(String::as_str)
                .unwrap_or("Нет совпадений");
            let info = format!(
                "{}. Показаны треки из {label}.",
                reason.trim_end_matches('.')
            );
            return Ok(json!({"results":tracks,"errors":{(source):info}}));
        }
    }
    primary.map(|results| json!({"results":results,"errors":{}}))
}

// Each IPC call owns one cancellable search, including any fallback requests.
#[tauri::command]
pub async fn search(
    state: State<'_, Shared>,
    query: String,
    source: String,
    request_id: u64,
    services: Option<Vec<String>>,
) -> Result<Value> {
    let route = session(&state)?;
    let (cancel, stopped) = tokio::sync::oneshot::channel();
    route.searches.lock().await.insert(request_id, cancel);
    let response = tokio::select! {
        _=stopped => Err("Отменено".to_owned()),
        result=catalog_response(&route.http, query.trim(), &source, services.as_deref().unwrap_or_default()) => result,
    };
    route.searches.lock().await.remove(&request_id);
    if let Ok(data) = &response {
        let items = rows(&data["results"]);
        if items
            .first()
            .is_some_and(|t| matches!(text(t, "source"), "youtube" | "soundcloud"))
        {
            route.remember_catalog(items).await;
        }
    }
    response
}

fn file(dir: &Location, id: &str) -> PathBuf {
    dir.0
        .join("audio-cache")
        .join(format!("{:x}.audio", Sha1::digest(id.as_bytes())))
}

async fn saved_id(path: &std::path::Path) -> String {
    tokio::fs::read_to_string(path.with_extension("recording"))
        .await
        .unwrap_or_default()
}
fn clean_label(s: &str) -> String {
    s.split_whitespace()
        .filter(|w| !w.starts_with('@'))
        .collect::<Vec<_>>()
        .join(" ")
        .replace('_', " ")
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
}
fn normalized(track: &Value) -> Value {
    let mut out = track.clone();
    let title = clean_label(text(track, "title"));
    let artist = clean_label(text(track, "artist"));
    let uploader = text(track, "source") == "soundcloud" || text(track, "id").starts_with("sc:");
    out["artist"] = json!(if uploader
        && (title.contains(['—', '–'])
            || title.contains(" - ")
            || title.to_lowercase().contains(&artist.to_lowercase()))
    {
        String::new()
    } else {
        artist
    });
    out["title"] = json!(title);
    out
}
fn words(s: &str) -> Vec<String> {
    clean_label(s)
        .to_lowercase()
        .replace('ё', "е")
        .split(|c: char| !c.is_alphanumeric())
        .filter(|v| !v.is_empty())
        .map(str::to_owned)
        .collect()
}
fn ranked<'a>(track: &Value, items: &'a [Value]) -> Vec<&'a Value> {
    let mut title = words(text(track, "title"));
    for suffix in [
        &["official", "music", "video"][..],
        &["official", "video"],
        &["official", "audio"],
        &["lyrics"],
    ] {
        if title.len() > suffix.len() && title[title.len() - suffix.len()..] == *suffix {
            title.truncate(title.len() - suffix.len());
            break;
        }
    }
    let artist = words(text(track, "artist").split(',').next().unwrap_or_default());
    let duration = track["duration"].as_u64().unwrap_or(0);
    let mut matches = Vec::new();
    for item in items {
        let name = words(text(item, "title"));
        let mut all = name.clone();
        all.extend(words(text(item, "artist")));
        let len = item["duration"].as_u64().unwrap_or(0);
        let diff = if duration > 0 && len > 0 {
            duration.abs_diff(len)
        } else {
            0
        };
        if title.is_empty()
            || diff > 15.max(duration / 10)
            || !title.iter().all(|w| all.contains(w))
            || !title.iter().any(|w| name.contains(w))
            || (!artist.is_empty()
                && !artist
                    .iter()
                    .filter(|w| !matches!(w.as_str(), "the" | "and" | "feat" | "ft"))
                    .any(|w| all.contains(w))
                && !(text(track, "id").starts_with("sc:")
                    && title.len() >= 2
                    && duration > 0
                    && len > 0
                    && diff <= 4))
        {
            continue;
        }
        if [
            "remix",
            "cover",
            "karaoke",
            "slowed",
            "reverb",
            "sped",
            "live",
            "nightcore",
            "ремикс",
            "кавер",
            "караоке",
            "instrumental",
            "bootleg",
            "mashup",
        ]
        .iter()
        .any(|tag| name.iter().any(|w| w == tag) && !title.iter().any(|w| w == tag))
        {
            continue;
        }
        matches.push((
            (name != title, !artist.iter().all(|w| all.contains(w)), diff),
            item,
        ));
    }
    matches.sort_by_key(|m| m.0);
    matches.into_iter().map(|m| m.1).collect()
}

async fn resolve(
    http: &Connection,
    track: &Value,
    priority: &str,
    quality: &str,
    retry: bool,
    hints: &[Value],
) -> Result<Stream> {
    let id = text(track, "id");
    if track["pinned"] == true {
        if let Some(key) = id.strip_prefix("yt:") {
            return youtube::resolve(http, key, quality)
                .await
                .map(|(a, v)| (a, v, id.to_owned()));
        }
        if let Some(key) = id.strip_prefix("sc:") {
            return soundcloud::resolve(http, key, true)
                .await
                .map(|a| (a, "SoundCloud", id.to_owned()));
        }
        return Err("Нет прямой записи".into());
    }
    let direct_yt = id.strip_prefix("yt:").filter(|_| !retry);
    let mut target = track.clone();
    if text(track, "title").trim().is_empty() || text(track, "artist").trim().is_empty() {
        if let Ok(info) = metadata::lookup(http, id).await {
            if !text(&info, "title").trim().is_empty() {
                target = info
            }
        }
    }
    target = normalized(&target);
    let artist = text(&target, "artist");
    let primary = if matches!(text(&target, "source"), "spotify" | "yandex") {
        artist.split(", ").next().unwrap_or(artist)
    } else {
        artist
    };
    let q = format!("{} {}", primary, text(&target, "title"));
    let direct_sc = id.strip_prefix("sc:").filter(|_| !retry);
    if text(&target, "title").trim().is_empty() {
        if let Some(key) = direct_yt {
            return youtube::resolve(http, key, quality)
                .await
                .map(|(a, v)| (a, v, id.to_owned()));
        }
        if let Some(key) = direct_sc {
            return soundcloud::resolve(http, key, true)
                .await
                .map(|source| (source, "SoundCloud", id.to_owned()));
        }
        return Err("Нет названия трека".into());
    }
    let order = if direct_yt.is_some() || (priority == "youtube" && direct_sc.is_none()) {
        ["youtube", "soundcloud"]
    } else {
        ["soundcloud", "youtube"]
    };
    // Only a direct ID needs a head start. For metadata, start both lookups immediately.
    let has_direct = direct_yt.is_some() || direct_sc.is_some();
    let mut attempts = futures_util::stream::FuturesUnordered::new();
    for (index, provider) in order.into_iter().enumerate() {
        let q = &q;
        let target = &target;
        attempts.push(async move {
            if index > 0 && has_direct {
                tokio::time::sleep(Duration::from_millis(160)).await;
            }
            let attempt = async {
                if provider == "soundcloud" {
                    if let Some(key) = direct_sc {
                        if let Ok(source) = soundcloud::resolve(http, key, true).await {
                            return Some((source, "SoundCloud", format!("sc:{key}")));
                        }
                    }
                }
                if provider == "youtube" {
                    if let Some(key) = direct_yt {
                        if let Ok(stream) = youtube::resolve(http, key, quality).await {
                            return Some((stream.0, stream.1, format!("yt:{key}")));
                        }
                    }
                }
                let hint = hints
                    .iter()
                    .find(|t| text(t, "source") == provider)
                    .map(|t| text(t, "id"));
                if let Some(key) = hint.and_then(|id| id.strip_prefix("sc:")) {
                    if let Ok(source) = soundcloud::resolve(http, key, true).await {
                        return Some((source, "SoundCloud", format!("sc:{key}")));
                    }
                }
                if let Some(key) = hint.and_then(|id| id.strip_prefix("yt:")) {
                    if let Ok(source) = youtube::resolve(http, key, quality).await {
                        return Some((source.0, source.1, format!("yt:{key}")));
                    }
                }
                let mut items = catalog(http, q.trim(), provider).await.unwrap_or_default();
                let title = text(target, "title").trim();
                if title != q.trim()
                    && ranked(target, &items)
                        .iter()
                        .all(|item| !retry && text(item, "id") == id)
                {
                    items = catalog(http, title, provider).await.ok()?;
                }
                for item in ranked(target, &items)
                    .into_iter()
                    .filter(|item| {
                        retry || (text(item, "id") != id && Some(text(item, "id")) != hint)
                    })
                    .take(3)
                {
                    let candidate = text(item, "id");
                    if let Some(key) = candidate.strip_prefix("sc:") {
                        if let Ok(audio) = soundcloud::resolve(http, key, true).await {
                            return Some((audio, "SoundCloud", format!("sc:{key}")));
                        }
                    } else if let Some(key) = candidate.strip_prefix("yt:") {
                        if let Ok(stream) = youtube::resolve(http, key, quality).await {
                            return Some((stream.0, stream.1, format!("yt:{key}")));
                        }
                    }
                }
                None
            };
            let budget = if provider == "youtube" { 45 } else { 15 };
            tokio::time::timeout(Duration::from_secs(budget), attempt)
                .await
                .ok()
                .flatten()
        });
    }
    use futures_util::StreamExt;
    while let Some(answer) = attempts.next().await {
        if let Some(stream) = answer {
            return Ok(stream);
        }
    }
    Err(format!(
        "Нет доступного аудио для «{}». Проверьте подключение и прокси.",
        q.trim()
    ))
}

#[tauri::command]
pub fn cancel_resolution(state: State<'_, Shared>, request_id: u64) {
    if let Ok(session) = session(state.inner()) {
        session.foreground.send_if_modified(|active| {
            if *active != request_id {
                return false;
            }
            *active = 0;
            true
        });
    }
}

#[tauri::command]
pub async fn resolve_stream(
    state: State<'_, Shared>,
    dir: State<'_, Location>,
    relay: State<'_, Relay>,
    track: Value,
    priority: Option<String>,
    quality: Option<String>,
    retry: Option<bool>,
    request_id: Option<u64>,
) -> Result<Value> {
    let route = session(state.inner())?;
    let token = request_id.unwrap_or(0);
    route.foreground.send_replace(token);
    let mut changes = route.foreground.subscribe();
    let path = file(&dir, text(&track, "id"));
    let retry = retry.unwrap_or(false);
    let cached = track["pinned"] != true && !retry && crate::storage_info::valid_audio(&path).await;
    let (source, via, candidate) = if cached {
        (Source::Cached(path.clone()), "Local", saved_id(&path).await)
    } else {
        // A superseded foreground lookup must not keep the per-track slot locked.
        tokio::select! {
            biased;
            _ = changes.changed(), if token != 0 => return Err("Отменено".into()),
            result = route.stream(&track, priority.as_deref().unwrap_or("soundcloud"),
                                  quality.as_deref().unwrap_or("high"), retry) => result?,
        }
    };
    let fragmented = matches!(source, Source::Playlist(..));
    Ok(
        json!({"url":relay.register(source)?,"fragmented":fragmented,"via":via,"candidateId":candidate,"cached":cached,"alternates":[],"cors":true}),
    )
}

#[tauri::command]
pub fn cancel_prefetch(state: State<'_, Shared>, request_id: u64) {
    if let Ok(route) = session(state.inner()) {
        route.background.send_if_modified(|active| {
            if *active != request_id {
                return false;
            }
            *active = 0;
            true
        });
    }
}

#[tauri::command]
pub async fn prefetch_stream(
    state: State<'_, Shared>,
    dir: State<'_, Location>,
    relay: State<'_, Relay>,
    buffer_cached: Option<bool>,
    request_id: Option<u64>,
    track: Value,
    priority: Option<String>,
    quality: Option<String>,
) -> Result<Option<Value>> {
    let route = session(state.inner())?;
    let id = text(&track, "id");
    route.background.send_replace(request_id.unwrap_or(0));
    let mut changes = route.background.subscribe();
    let path = file(&dir, id);
    if crate::storage_info::valid_audio(&path).await {
        if buffer_cached.unwrap_or(false) {
            let candidate = saved_id(&path).await;
            let url = relay.register(Source::Cached(path))?;
            return Ok(Some(
                json!({"url":url,"via":"Local","candidateId":candidate,"cached":true,"alternates":[],"cors":true}),
            ));
        }
        return Ok(None);
    }
    let (source, via, candidate) = tokio::select! {
        biased;
        _ = changes.changed() => return Ok(None),
        result = route.stream(&track, priority.as_deref().unwrap_or("soundcloud"),
                              quality.as_deref().unwrap_or("high"), false) => result?,
    };
    let fragmented = matches!(source, Source::Playlist(..));
    Ok(Some(
        json!({"url":relay.register(source)?,"fragmented":fragmented,"via":via,"candidateId":candidate,"cached":false,"alternates":[],"cors":true}),
    ))
}

// Only the explicit download action enters this path. Never called by resolve_stream.
#[tauri::command]
pub async fn cache_track(
    state: State<'_, Shared>,
    dir: State<'_, Location>,
    track: Value,
) -> Result<bool> {
    let id = track["id"]
        .as_str()
        .filter(|s| !s.is_empty())
        .ok_or("Нет ID трека")?;
    let path = file(&dir, id);
    if crate::storage_info::valid_audio(&path).await {
        return Ok(true);
    }
    let http = client(state.inner())?;
    let key = if let Some(sc) = id.strip_prefix("sc:") {
        sc.to_owned()
    } else {
        let q = format!("{} {}", text(&track, "artist"), text(&track, "title"));
        let items = catalog(&http, &q, "soundcloud").await?;
        text(
            ranked(&track, &items)
                .first()
                .ok_or("Нет совпадения SoundCloud")?,
            "id",
        )
        .trim_start_matches("sc:")
        .to_owned()
    };
    let Source::Remote(_, url) = soundcloud::resolve(&http, &key, false).await? else {
        return Err("Нет файла SoundCloud".into());
    };
    let mut response = http
        .get(url)
        .send()
        .await
        .and_then(|r| r.error_for_status())
        .map_err(|e| e.without_url().to_string())?;
    if response.status() != 200
        || !response
            .headers()
            .get("content-type")
            .and_then(|s| s.to_str().ok())
            .is_some_and(|s| s.starts_with("audio/"))
    {
        return Err("Не получен полный аудиофайл".into());
    }
    let folder = path.parent().ok_or("Нет каталога загрузок")?;
    tokio::fs::create_dir_all(folder)
        .await
        .map_err(|e| e.to_string())?;
    let (out, tmp) = tempfile::NamedTempFile::new_in(folder)
        .map_err(|e| e.to_string())?
        .into_parts();
    let mut out = tokio::fs::File::from_std(out);
    let mut total = 0;
    while let Some(bytes) = response
        .chunk()
        .await
        .map_err(|e| e.without_url().to_string())?
    {
        out.write_all(&bytes).await.map_err(|e| e.to_string())?;
        total += bytes.len();
    }
    if total <= 1024 {
        return Err("Пустой поток".into());
    }
    out.flush().await.map_err(|e| e.to_string())?;
    out.sync_all().await.map_err(|e| e.to_string())?;
    drop(out);
    if !crate::storage_info::valid_audio(&tmp).await {
        return Err("Получен фрагмент вместо аудиофайла".into());
    }
    tmp.persist(&path).map_err(|e| e.to_string())?;
    tokio::fs::write(path.with_extension("recording"), format!("sc:{key}"))
        .await
        .map_err(|e| e.to_string())?;
    Ok(true)
}

#[tauri::command]
pub async fn save_track(
    state: State<'_, Shared>,
    dir: State<'_, Location>,
    track: Value,
) -> Result<Value> {
    let name: String = format!("{} - {}", text(&track, "artist"), text(&track, "title"))
        .chars()
        .take(120)
        .map(|c| {
            if c.is_control() || "<>:\"/\\|?*".contains(c) {
                '_'
            } else {
                c
            }
        })
        .collect();
    let Some(selection) = rfd::AsyncFileDialog::new()
        .set_title("Скачать трек")
        .set_file_name(format!("{name}.mp3"))
        .add_filter("Audio", &["mp3"])
        .save_file()
        .await
    else {
        return Ok(json!({"saved":false}));
    };
    let destination = selection.path().to_path_buf();
    let cached = file(&dir, text(&track, "id"));
    cache_track(state, dir, track).await?;
    if cached != destination {
        let parent = destination.parent().ok_or("Недоступен каталог")?;
        let (file, tmp) = tempfile::NamedTempFile::new_in(parent)
            .map_err(|e| e.to_string())?
            .into_parts();
        let mut out = tokio::fs::File::from_std(file);
        let mut src = tokio::fs::File::open(cached)
            .await
            .map_err(|e| e.to_string())?;
        tokio::io::copy(&mut src, &mut out)
            .await
            .map_err(|e| e.to_string())?;
        out.flush().await.map_err(|e| e.to_string())?;
        out.sync_all().await.map_err(|e| e.to_string())?;
        drop(out);
        tmp.persist(&destination).map_err(|e| e.to_string())?;
    }
    Ok(json!({"saved":true,"path":destination}))
}

// Restrict lookups to music-related, non-disambiguation articles.
#[tauri::command]
pub async fn bio(state: State<'_, Shared>, name: String) -> Result<Value> {
    let http = client(state.inner())?;
    let name = name.trim();
    if name.is_empty() || name.len() > 200 { return Ok(Value::Null); }
    let music = regex::Regex::new(r"(?i)музык|групп|пев|исполнител|композитор|рэпер|рок-|продюсер|артист|диджей|musician|singer|songwriter|composer|rapper|band\b|music producer|music duo|musical|record producer|\bdj\b").unwrap();
    for lang in ["ru","en"] {
        let mut url = Url::parse(&format!("https://{lang}.wikipedia.org/api/rest_v1/page/summary/")).map_err(|e|e.to_string())?;
        url.path_segments_mut().unwrap().pop_if_empty().push(&name.replace(' ', "_"));
        let Ok(Ok(page)) = tokio::time::timeout(Duration::from_secs(4),fetch(&http,url.as_str(),&[])).await else {continue};
        let intro = text(&page,"extract");
        let desc = text(&page,"description");
        let title = text(&page,"title");
        let source = text(&page["content_urls"]["desktop"],"page");
        if page["type"]=="disambiguation" || intro.is_empty()
            || !source.starts_with(&format!("https://{lang}.wikipedia.org/wiki/"))
            || !music.is_match(&format!("{desc} {}",intro.chars().take(180).collect::<String>()))
            || !(title.to_lowercase()==name.to_lowercase() || intro.to_lowercase().chars().take(180).collect::<String>().contains(&name.to_lowercase())) {continue}
        let image = [&page["originalimage"],&page["thumbnail"]].into_iter()
            .filter(|r|r["width"].as_u64().unwrap_or(0)<=3600)
            .map(|r|text(r,"source")).find(|s|s.starts_with("https://upload.wikimedia.org/")||s.starts_with("https://thumb.wikimedia.org/"));
        return Ok(json!({"text":intro,"url":source,"image":image,"description":desc}));
    }
    Ok(Value::Null)
}

#[tauri::command]
pub async fn artist_photo(state: State<'_, Shared>, name: String) -> Result<String> {
    let http = client(state.inner())?;
    let response = fetch(
        &http,
        "https://itunes.apple.com/search",
        &[("term", &name), ("entity", "song"), ("limit", "4")],
    )
    .await?;
    Ok(rows(&response["results"])
        .iter()
        .find(|r| text(r, "artistName").to_lowercase() == name.to_lowercase())
        .map(|r| text(r, "artworkUrl100").to_owned())
        .unwrap_or_default())
}

#[tauri::command]
pub async fn cache_cover(state: State<'_, Shared>, payload: Value) -> Result<Option<String>> {
    let http = client(state.inner())?;
    // WebView2 may display cross-origin images but deny canvas access.
    // Accept only YouTube thumbnail paths and reconstruct a fixed HTTPS origin.
    if let Ok(url) = Url::parse(text(&payload, "url")) {
        let path: Vec<_> = url.path().split('/').collect();
        if matches!(
            url.host_str(),
            Some("i.ytimg.com" | "i1.ytimg.com" | "i2.ytimg.com" | "i3.ytimg.com" | "i4.ytimg.com")
        ) && path.len() == 4
            && matches!(path[1], "vi" | "vi_webp")
            && path[2].len() == 11
            && path[2]
                .bytes()
                .all(|c| c.is_ascii_alphanumeric() || matches!(c, b'_' | b'-'))
            && matches!(
                path[3],
                "hqdefault.jpg"
                    | "mqdefault.jpg"
                    | "sddefault.jpg"
                    | "maxresdefault.jpg"
                    | "default.jpg"
                    | "hqdefault.webp"
                    | "mqdefault.webp"
                    | "maxresdefault.webp"
            )
        {
            use base64::Engine;
            let response = http
                .get(format!("https://i.ytimg.com{}", url.path()))
                .timeout(Duration::from_secs(6))
                .send()
                .await
                .map_err(err)?
                .error_for_status()
                .map_err(err)?;
            if response.content_length().unwrap_or(u64::MAX) > 3_000_000 {
                return Ok(None);
            }
            let bytes = response.bytes().await.map_err(err)?;
            let mime = if bytes.starts_with(&[0xff, 0xd8, 0xff]) {
                "image/jpeg"
            } else if bytes.starts_with(b"RIFF") && bytes.get(8..12) == Some(b"WEBP") {
                "image/webp"
            } else {
                return Ok(None);
            };
            let encoded = base64::engine::general_purpose::STANDARD.encode(bytes);
            return Ok(Some(format!("data:{mime};base64,{encoded}")));
        }
    }
    let q = format!("{} {}", text(&payload, "artist"), text(&payload, "title"));
    if q.trim().is_empty() {
        return Ok(None);
    }
    Ok(catalog(&http, &q, "itunes")
        .await?
        .first()
        .map(|r| text(r, "artwork").to_owned()))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn fallback_respects_source_selection() {
        let enabled = ["itunes".to_owned(), "spotify".to_owned()];
        assert_eq!(
            fallback_catalogs("spotify", &enabled),
            vec![("itunes", "iTunes")]
        );
        assert!(fallback_catalogs("spotify", &enabled[1..]).is_empty());
        assert!(fallback_catalogs("yandex", &[]).is_empty());
    }

    #[tokio::test]
    #[ignore = "online catalog metadata only"]
    async fn live_provider_search() {
        let http = crate::network::client(None).unwrap();
        let enabled = ["spotify".into(), "yandex".into(), "itunes".into()];
        for provider in ["yandex", "spotify"] {
            let data = catalog_response(&http, "Queen", provider, &enabled)
                .await
                .unwrap();
            let tracks = rows(&data["results"]);
            assert!(!tracks.is_empty());
            let actual = text(&tracks[0], "source");
            println!(
                "{provider}: {} via {actual}, {}",
                tracks.len(),
                data["errors"]
            );
            if provider == "yandex" {
                assert_eq!(actual, "yandex");
            }
            if actual != provider {
                assert!(data["errors"][provider].is_string());
            }
        }
    }

    #[test]
    fn upload_names() {
        let target = normalized(
            &json!({"id":"sc:1","artist":"@@xcyqjkk","title":"потемкин_окраин_—_щеночек_зомби"}),
        );
        assert_eq!(target["artist"], "");
        assert_eq!(
            ranked(
                &target,
                &[json!({"artist":"Потёмкин Окраин","title":"Щеночек зомби"})]
            )
            .len(),
            1
        );
    }
    #[tokio::test]
    #[ignore]
    async fn live_youtube() {
        let http = crate::network::client(None).unwrap();
        let start = std::time::Instant::now();
        let (source, via) = youtube::resolve(&http, "6wv84OUmnwg", "high")
            .await
            .unwrap();
        let relay = Relay::start().unwrap();
        let mut response = http
            .get(relay.register(source).unwrap())
            .header("Range", "bytes=0-")
            .send()
            .await
            .unwrap();
        assert!(response.status().is_success());
        assert!(!response.chunk().await.unwrap().unwrap().is_empty());
        println!("{via} first bytes {:?}", start.elapsed());
    }
    #[tokio::test]
    #[ignore]
    async fn live_catalog() {
        let http = crate::network::client(None).unwrap();
        let data = catalog(&http, "кино", "yandex").await.unwrap();
        assert!(!data.is_empty());
        let relay = Relay::start().unwrap();
        for (query, id) in [
            (
                "хмора и потемкин окраин колючий чертополох",
                "sc:2327305076",
            ),
            ("потемкин окраин щеночек зомби", "sc:2167748592"),
        ] {
            let items = catalog(&http, query, "soundcloud").await.unwrap();
            let item = items.iter().find(|row| row["id"] == id).unwrap();
            let (src, via, _) = resolve(&http, item, "soundcloud", "high", false, &[])
                .await
                .unwrap();
            assert_eq!(via, "SoundCloud");
            let url = relay.register(src).unwrap();
            for range in ["bytes=0-4095", "bytes=-4096"] {
                let response = http.get(&url).header("Range", range).send().await.unwrap();
                assert_eq!(response.status(), 206);
                assert_eq!(response.bytes().await.unwrap().len(), 4096);
            }
        }
    }
    #[tokio::test]
    #[ignore = "online catalog metadata only"]
    async fn live_search_metadata() {
        use futures_util::StreamExt;
        let http = crate::network::client(None).unwrap();
        let start = std::time::Instant::now();
        let mut queries = futures_util::stream::FuturesUnordered::new();
        for provider in ["soundcloud", "youtube", "itunes", "yandex", "spotify"] {
            let client = &http;
            queries.push(async move {
                let result = tokio::time::timeout(
                    Duration::from_secs(8),
                    catalog(client, "Queen", provider),
                )
                .await;
                (provider, result)
            });
        }
        let mut matched = 0;
        while let Some((name, result)) = queries.next().await {
            if let Ok(Ok(items)) = result {
                let hits = items
                    .iter()
                    .filter(|t| words(text(t, "artist")).contains(&"queen".to_string()))
                    .count();
                matched += hits;
                println!("{name}: {hits}/{} at {:?}", items.len(), start.elapsed());
            } else {
                println!("{name}: no response at {:?}", start.elapsed());
            }
        }
        assert!(matched > 0);
    }

    #[test]
    fn fallback_matches() {
        let target = json!({"title":"Снег","artist":"Группа","duration":186});
        let list = [
            json!({"title":"Снег (ремикс)","artist":"Группа"}),
            json!({"title":"Снег","artist":"Другой"}),
            json!({"title":"Снег","artist":"Группа","duration":35}),
            json!({"title":"ГРУППА — Снег","artist":"Uploader","duration":190}),
        ];
        assert_eq!(ranked(&target, &list), vec![&list[3]]);
    }
}
