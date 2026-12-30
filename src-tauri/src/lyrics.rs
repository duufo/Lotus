use crate::{
    music::{client, fetch},
    Shared,
};
use regex::Regex;
use reqwest::Client;
use serde_json::{json, Value};
use std::sync::LazyLock;
use tauri::State;

static STAMP: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"\[\d{1,2}:\d\d(?:[.:]\d+)?\]").unwrap());
static SECTION: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(
    r"(?i)\[(?:(?:pre|post)[ -]?)?(?:lyrics (?:for|of)|текст песни|текст трека|intro|outro|verse|chorus|bridge|hook|instrumental|break|solo|интро|вступление|бридж|куплет|припев|предприпев|переход|проигрыш|оутро|аутро|соло|финал)[^\]]*\]"
).unwrap()
});
static CREDIT: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"(?i)^\d+\s*contributors?(?:\s*translations?[^\[]*)?").unwrap());
fn clean(input: &str, timed: bool) -> String {
    input
        .lines()
        .filter_map(|line| {
            let line = CREDIT.replace(line.trim(), "");
            let text = SECTION.replace_all(&line, "");
            let plain = STAMP.replace_all(&text, "");
            if plain.trim().is_empty()
                && !text.starts_with("[offset:")
                && !(timed
                    && STAMP.is_match(&line)
                    && STAMP.replace_all(&line, "").trim().is_empty())
            {
                return None;
            }
            Some(if timed { text.trim() } else { plain.trim() }.to_owned())
        })
        .collect::<Vec<_>>()
        .join("\n")
}

fn response(raw: &str, source: &str, timed: bool) -> Option<Value> {
    let s = clean(raw, timed);
    if s.is_empty() {
        return None;
    }
    if timed && STAMP.is_match(&s) {
        Some(json!({"source":source,"synced":s,"plain":null}))
    } else {
        Some(json!({"source":source,"synced":null,"plain":s}))
    }
}

fn duration_ok(actual: f64, expected: f64) -> bool {
    expected <= 0. || (expected - actual).abs() <= 2.
}

async fn netease(http: &Client, title: &str, artist: &str, duration: f64) -> Option<Value> {
    let query = format!("{artist} {title}");
    let res = fetch(
        http,
        "https://music.163.com/api/search/get",
        &[
            ("s", &query),
            ("type", "1"),
            ("offset", "0"),
            ("limit", "5"),
        ],
    )
    .await
    .ok()?;
    let song = res["result"]["songs"].as_array()?.iter().find(|r| {
        r["name"].as_str().unwrap_or("").to_lowercase() == title.to_lowercase()
            && r["artists"].as_array().is_some_and(|artists| {
                artists
                    .iter()
                    .any(|a| artist_matches(a["name"].as_str().unwrap_or(""), artist))
            })
            && duration_ok(r["duration"].as_f64().unwrap_or(0.) / 1000., duration)
    })?;
    let id = song["id"].as_u64()?.to_string();
    let lyrics = fetch(
        http,
        "https://music.163.com/api/song/lyric",
        &[
            ("id", &id),
            ("lv", "-1"),
            ("kv", "-1"),
            ("yv", "-1"),
            ("tv", "-1"),
        ],
    )
    .await
    .ok()?;
    let base = lyrics["lrc"]["lyric"]
        .as_str()
        .and_then(|s| response(s, "NetEase", true));
    let yrc = lyrics["yrc"]["lyric"]
        .as_str()
        .filter(|s| s.contains("](") && s.len() < 1_048_576);
    let mut result =
        base.or_else(|| yrc.map(|_| json!({"source":"NetEase","synced":null,"plain":null})))?;
    if let Some(raw) = yrc {
        result["yrc"] = json!(raw);
    }
    result["duration"] = json!(song["duration"].as_f64().unwrap_or_default() / 1000.);
    Some(result)
}

// Extract text only inside the lyrics containers. Nested annotations use their
// own divs; stopping at the first closing tag would truncate the verse.
fn genius_text(html: &str) -> String {
    static TAG: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"(?is)<[^>]+>").unwrap());
    let mut out = String::new();
    let mut level = 0;
    let mut end = 0;
    for m in TAG.find_iter(html) {
        let tag = m.as_str();
        if level > 0 {
            out.push_str(&html[end..m.start()]);
        }
        if tag.starts_with("<div") && (level > 0 || tag.contains("data-lyrics-container=\"true\""))
        {
            level += 1;
        } else if level > 0 && tag.starts_with("</div") {
            level -= 1;
            if level == 0 {
                out.push('\n');
            }
        } else if level > 0 && tag.starts_with("<br") {
            out.push('\n');
        }
        end = m.end();
    }
    out.replace("&#x27;", "'")
        .replace("&#39;", "'")
        .replace("&quot;", "\"")
        .replace("&nbsp;", " ")
        .replace("&lt;", "<")
        .replace("&gt;", ">")
        .replace("&amp;", "&")
}

async fn genius(http: &Client, title: &str, artist: &str) -> Option<Value> {
    let query = format!("{artist} {title}");
    let response_data = fetch(
        http,
        "https://genius.com/api/search/multi",
        &[("q", &query)],
    )
    .await
    .ok()?;
    let sections = response_data["response"]["sections"].as_array()?;
    for section in sections {
        let Some(hits) = section["hits"].as_array() else {
            continue;
        };
        for hit in hits {
            let song = &hit["result"];
            if !artist_matches(
                song["primary_artist"]["name"].as_str().unwrap_or(""),
                artist,
            ) || song["title"].as_str().unwrap_or("").trim().to_lowercase()
                != title.to_lowercase()
            {
                continue;
            }
            let Some(link) = song["url"].as_str() else {
                continue;
            };
            let Ok(url) = reqwest::Url::parse(link) else {
                continue;
            };
            if url.scheme() != "https" || url.host_str() != Some("genius.com") {
                continue;
            }
            let mut res = http
                .get(url)
                .timeout(std::time::Duration::from_secs(14))
                .send()
                .await
                .ok()?
                .error_for_status()
                .ok()?;
            let mut bytes = Vec::new();
            while let Some(chunk) = res.chunk().await.ok()? {
                if bytes.len() + chunk.len() > 4 * 1024 * 1024 {
                    return None;
                }
                bytes.extend_from_slice(&chunk);
            }
            let plain = genius_text(std::str::from_utf8(&bytes).ok()?);
            if let Some(result) = response(&plain, "Genius", false) {
                return Some(result);
            }
        }
    }
    None
}

fn artist_matches(actual: &str, wanted: &str) -> bool {
    let norm = |s: &str| {
        s.to_lowercase()
            .replace('ё', "е")
            .split(|c: char| !c.is_alphanumeric())
            .filter(|w| !w.is_empty())
            .collect::<Vec<_>>()
            .join(" ")
    };
    let a = norm(actual);
    let b = norm(wanted);
    b.is_empty()
        || (!a.is_empty()
            && (a == b
                || a.starts_with(&(b.clone() + " feat "))
                || b.starts_with(&(a.clone() + " feat "))
                || norm(wanted.split(',').next().unwrap_or("")) == a))
}

async fn lrclib(
    http: &Client,
    title: &str,
    artist: &str,
    duration: f64,
) -> Result<Option<Value>, String> {
    let mut fallback = None;
    let mut answered = false;
    for method in ["get", "search"] {
        let seconds = duration.round().to_string();
        let mut query = vec![("track_name", title), ("artist_name", artist)];
        if method == "get" && duration > 0. {
            query.push(("duration", &seconds));
        }
        let Ok(res) = fetch(http, &format!("https://lrclib.net/api/{method}"), &query).await else {
            continue;
        };
        answered = true;
        let mut best = None;
        let mut distance = f64::MAX;
        for row in res
            .as_array()
            .map(Vec::as_slice)
            .unwrap_or_else(|| std::slice::from_ref(&res))
        {
            if row["trackName"]
                .as_str()
                .unwrap_or("")
                .trim()
                .to_lowercase()
                != title.to_lowercase()
                || !artist_matches(row["artistName"].as_str().unwrap_or(""), artist)
            {
                continue;
            }
            let actual = row["duration"].as_f64().unwrap_or_default();
            if !duration_ok(actual, duration) {
                continue;
            }
            let delta = (actual - duration).abs();
            if let Some(raw) = row["syncedLyrics"].as_str().filter(|s| STAMP.is_match(s)) {
                if delta < distance {
                    if let Some(mut item) = response(raw, "LRCLIB", true) {
                        item["duration"] = json!(actual);
                        best = Some(item);
                        distance = delta;
                    }
                }
            }
            if fallback.is_none() {
                fallback = if row["instrumental"] == true {
                    Some(json!({"source":"LRCLIB","instrumental":true,"plain":null,"synced":null}))
                } else {
                    row["plainLyrics"]
                        .as_str()
                        .and_then(|s| response(s, "LRCLIB", false))
                };
            }
        }
        if best.is_some() {
            return Ok(best);
        }
    }
    if !answered {
        return Err("LRCLIB недоступен".into());
    }
    Ok(fallback)
}

#[tauri::command]
pub async fn get_lyrics(
    state: State<'_, Shared>,
    track: Value,
    provider: Option<String>,
) -> Result<Value, String> {
    let http = client(state.inner())?;
    let artist = track["artist"].as_str().unwrap_or("").trim();
    let title = track["title"].as_str().unwrap_or("").trim();
    let duration = track["duration"].as_f64().unwrap_or_default();
    let empty = json!({"plain":null,"synced":null,"source":""});
    let selected = provider.as_deref().unwrap_or("LRCLIB");
    let request = async {
        let item = match selected {
            "LRCLIB" => lrclib(&http, title, artist, duration).await?,
            "NetEase" => netease(&http, title, artist, duration).await,
            "Genius" => genius(&http, title, artist).await,
            "Lyrics.ovh" => {
                let mut url = reqwest::Url::parse("https://api.lyrics.ovh/v1").unwrap();
                url.path_segments_mut().unwrap().push(artist).push(title);
                fetch(&http, url.as_str(), &[])
                    .await?
                    .get("lyrics")
                    .and_then(Value::as_str)
                    .and_then(|s| response(s, "Lyrics.ovh", false))
            }
            _ => return Err("Неизвестный источник текста".to_string()),
        };
        Ok(item.unwrap_or(empty))
    };
    tokio::time::timeout(std::time::Duration::from_secs(12), request)
        .await
        .map_err(|_| "Таймаут текста".to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;
    #[tokio::test]
    #[ignore = "online timing check, only prints counts"]
    async fn live_lyrics_timing() {
        let http = crate::network::client(None).unwrap();
        let mut found = 0;
        for (artist, title) in [
            ("Bing Crosby", "Silent Night"),
            ("Judy Collins", "Amazing Grace"),
            ("Ella Fitzgerald", "Auld Lang Syne"),
        ] {
            match lrclib(&http, title, artist, 0.).await {
                Ok(Some(item)) => {
                    let stamps = item["synced"]
                        .as_str()
                        .map(|s| STAMP.find_iter(s).count())
                        .unwrap_or_default();
                    println!("{artist} / {title}: {stamps} timestamps");
                    if stamps > 1 {
                        found += 1
                    }
                }
                Ok(None) => println!("{artist}: no match"),
                Err(e) => println!("{artist}: {e}"),
            }
        }
        assert!(found > 0);
    }
    #[tokio::test]
    #[ignore = "online word timing check, only prints counts"]
    async fn live_word_timing() {
        let http = crate::network::client(None).unwrap();
        let data = netease(&http, "Amazing Grace", "Hayley Westenra", 220.)
            .await
            .unwrap();
        let raw = data["yrc"].as_str().unwrap();
        let count = Regex::new(r"\(\d+,\d+,\d+\)")
            .unwrap()
            .find_iter(raw)
            .count();
        println!("YRC timing intervals: {count}");
        assert!(count > 5);
    }
    #[test]
    fn plain_stays_plain() {
        assert!(response("abc", "test", false).unwrap()["synced"].is_null());
        assert!(artist_matches("АртИст", "артист"));
        assert!(!artist_matches("Someone", "Someone else"));
    }
    #[test]
    fn headings_and_timing() {
        assert_eq!(
            genius_text(
                r#"outside<div data-lyrics-container="true">A<br/><div>B</div>C</div>outside"#
            ),
            "A\nBC\n"
        );
        let text="17 ContributorsTranslationsEnglish\n[Текст песни «x»]\n[00:02][Bridge]\n[00:28.50]Привет (эй)";
        assert_eq!(clean(text, true), "[00:28.50]Привет (эй)");
        assert_eq!(clean(text, false), "Привет (эй)");
        assert!(!duration_ok(207., 180.));
        assert_eq!(clean("[00:02]A\n[00:04]", true), "[00:02]A\n[00:04]");
    }
}
