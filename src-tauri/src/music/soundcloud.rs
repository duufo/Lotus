use super::*;
use regex::Regex;
use tokio::sync::Mutex;
static KEY: Mutex<(String, u64)> = Mutex::const_new((String::new(), 0));
const SEARCH: &str = "https://api-v2.soundcloud.com/search/tracks";

async fn extract(http: &Client, body: &str) -> Option<String> {
    let re = Regex::new(r#"(?i)client_?id["']?\s*[:=]\s*["']?([a-z0-9]{32})"#).unwrap();
    let mut seen = std::collections::HashSet::new();
    for m in re.captures_iter(body).take(8) {
        let id = &m[1];
        if !seen.insert(id.to_owned()) {
            continue;
        }
        if let Ok(data) = fetch(
            http,
            SEARCH,
            &[("client_id", id), ("q", "test"), ("limit", "1")],
        )
        .await
        {
            if data["collection"].is_array() {
                return Some(id.into());
            }
        }
    }
    None
}
async fn discover(http: &Client) -> Option<String> {
    let scripts = Regex::new(r#"https://a-v2\.sndcdn\.com/assets/[\w.-]+\.js"#).unwrap();
    for site in ["https://m.soundcloud.com/", "https://soundcloud.com/"] {
        let Ok(html) = page(http.get(site)).await else {
            continue;
        };
        if let Some(id) = extract(http, &html).await {
            return Some(id);
        }
        let links: Vec<_> = scripts.find_iter(&html).map(|m| m.as_str()).collect();
        for link in links.into_iter().rev().take(4) {
            if let Ok(js) = page(http.get(link)).await {
                if let Some(id) = extract(http, &js).await {
                    return Some(id);
                }
            }
        }
    }
    None
}
async fn key(http: &Client) -> Result<String> {
    for name in ["SOUNDCLOUD_CLIENT_ID", "SOUNDCLOUD_API_KEY"] {
        if let Ok(id) = std::env::var(name) {
            if !id.is_empty() {
                return Ok(id);
            }
        }
    }
    let mut cache = KEY.lock().await;
    if cache.1 > timestamp() {
        return Ok(cache.0.clone());
    }
    let id = tokio::time::timeout(Duration::from_secs(10), discover(http))
        .await
        .ok()
        .flatten()
        .ok_or("SoundCloud не выдал client_id")?;
    *cache = (id.clone(), timestamp() + 3600000);
    Ok(id)
}
async fn api(http: &Client, url: &str, query: &[(&str, &str)]) -> Result<(Value, String)> {
    for attempt in 0..2 {
        let id = key(http).await?;
        let response = http
            .get(url)
            .query(query)
            .query(&[("client_id", &id)])
            .timeout(Duration::from_secs(6))
            .send()
            .await
            .map_err(err)?;
        if matches!(response.status().as_u16(), 401 | 403) && attempt == 0 {
            KEY.lock().await.1 = 0;
            continue;
        }
        return Ok((
            response
                .error_for_status()
                .map_err(err)?
                .json()
                .await
                .map_err(err)?,
            id,
        ));
    }
    Err("Ошибка SoundCloud".into())
}
pub(super) async fn search(http: &Client, q: &str) -> Result<Value> {
    Ok(api(http, SEARCH, &[("q", q), ("limit", "24")]).await?.0)
}

fn cdn(url: &Url) -> bool {
    url.scheme() == "https"
        && url.host_str().is_some_and(|h| {
            h == "playback.media-streaming.soundcloud.cloud"
                || h.ends_with(".sndcdn.com")
                || h.ends_with(".soundcloud.com")
        })
}
// SoundCloud MP3 playlists encode the inclusive byte offsets in each segment URL.
fn segments(body: &str, base: &Url) -> Option<Vec<(u64, Url)>> {
    if !body.starts_with("#EXTM3U")
        || body.contains("#EXT-X-KEY")
        || !body.contains("#EXT-X-ENDLIST")
    {
        return None;
    }
    let mut parts = Vec::new();
    let mut offset = 0;
    for line in body
        .lines()
        .map(str::trim)
        .filter(|s| !s.starts_with('#') && !s.is_empty())
    {
        let url = base.join(line).ok()?;
        if !cdn(&url) || parts.len() >= 4096 {
            return None;
        }
        let mut path = url.path().strip_prefix("/media/")?.split('/');
        let start = path.next()?.parse::<u64>().ok()?;
        let end = path.next()?.parse::<u64>().ok()?;
        if start != offset || end < start {
            return None;
        }
        offset = end.checked_add(1)?;
        parts.push((offset, url))
    }
    (!parts.is_empty()).then_some(parts)
}
// Keep the manifest in playback order. Only byte-range clients need a size index.
fn fragments(body: &str, base: &Url) -> Option<Vec<Url>> {
    if !body.starts_with("#EXTM3U")
        || !body.contains("#EXT-X-ENDLIST")
        || body.contains("#EXT-X-KEY")
        || body.contains("BYTERANGE")
    {
        return None;
    }
    let mut urls = Vec::new();
    for line in body.lines().map(str::trim).filter(|s| !s.is_empty()) {
        let path = if let Some(map) = line.strip_prefix("#EXT-X-MAP:URI=\"") {
            if !urls.is_empty() {
                return None;
            }
            map.split_once('"')?.0
        } else if line.starts_with('#') {
            continue;
        } else if urls.is_empty() {
            return None;
        } else {
            line
        };
        let url = base.join(path).ok()?;
        if !cdn(&url) || urls.len() >= 4096 {
            return None;
        }
        urls.push(url);
    }
    if urls.len() < 2 {
        return None;
    }
    Some(urls)
}

pub(super) async fn resolve(http: &Client, id: &str, hls: bool) -> Result<Source> {
    if id.is_empty() || !id.bytes().all(|c| c.is_ascii_digit()) {
        return Err("Нет ID SoundCloud".into());
    }
    let endpoint = format!("https://api-v2.soundcloud.com/tracks/{id}");
    let (data, key) = api(http, &endpoint, &[]).await?;
    if data["streamable"] == false || data["policy"] == "SNIP" {
        return Err("Недоступная запись SoundCloud".into());
    }
    let mut formats = rows(&data["media"]["transcodings"])
        .iter()
        .filter(|v| v["snipped"] != true)
        .collect::<Vec<_>>();
    formats.sort_by_key(|r| r["format"]["protocol"] != "progressive");
    for row in formats {
        let proto = text(&row["format"], "protocol");
        if proto != "progressive"
            && !(hls
                && proto == "hls"
                && (text(row, "preset").contains("mp3")
                    || text(&row["format"], "mime_type").starts_with("audio/mp4")
                    || text(&row["format"], "mime_type").contains("mpeg")))
        {
            continue;
        }
        let Ok(api) = Url::parse(text(row, "url")) else {
            continue;
        };
        if api.scheme() != "https" || api.host_str() != Some("api-v2.soundcloud.com") {
            continue;
        }
        let mut args = vec![("client_id", key.as_str())];
        if let Some(auth) = data["track_authorization"].as_str() {
            args.push(("track_authorization", auth))
        }
        let Ok(info) = fetch(http, api.as_str(), &args).await else {
            continue;
        };
        let Ok(url) = Url::parse(text(&info, "url")) else {
            continue;
        };
        if !cdn(&url) {
            continue;
        }
        if proto == "progressive" {
            if probe(http, &url).await {
                return Ok(Source::Remote(http.clone(), url));
            }
        } else if let Ok(body) = page(http.get(url.clone())).await {
            if let Some(parts) = fragments(&body, &url) {
                return Ok(Source::Playlist(http.clone(), parts.into()));
            }
            if let Some(parts) = segments(&body, &url) {
                if probe(http, &parts[0].1).await {
                    return Ok(Source::Segments(http.clone(), parts.into()));
                }
            }
        }
    }
    let mut url = Url::parse(&format!("{endpoint}/stream")).unwrap();
    url.query_pairs_mut().append_pair("client_id", &key);
    if probe(http, &url).await {
        return Ok(Source::Remote(http.clone(), url));
    }
    Err("SoundCloud не вернул аудио".into())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn mp3_segments() {
        let base = "https://cf-hls-media.sndcdn.com/list".parse().unwrap();
        let body = "#EXTM3U\n/media/0/50/a\n/media/51/100/b\n#EXT-X-ENDLIST";
        assert_eq!(segments(body, &base).unwrap()[1].0, 101);
        assert!(segments(&body.replace("51", "52"), &base).is_none());
        assert!(segments(&body.replace("/media", "https://localhost/media"), &base).is_none());
    }
}
