use super::*;
use tokio::sync::Mutex;

static TOKEN: Mutex<(String, u64)> = Mutex::const_new((String::new(), 0));
static RESUME: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(0);
use std::sync::atomic::Ordering::Relaxed;

fn rate_limit_error() -> String {
    let seconds = RESUME.load(Relaxed).saturating_sub(timestamp()).div_ceil(1000);
    let minutes = seconds.div_ceil(60);
    let delay = if minutes >= 60 {
        format!("{} ч {} мин", minutes / 60, minutes % 60)
    } else if seconds >= 60 {
        format!("{minutes} мин")
    } else {
        format!("{seconds} с")
    };
    format!("Лимит запросов. Повторите через {delay}")
}

async fn request(req: reqwest::RequestBuilder) -> Result<reqwest::Response> {
    if RESUME.load(Relaxed) > timestamp() {
        return Err(rate_limit_error());
    }
    let res = req
        .timeout(Duration::from_secs(5))
        .send()
        .await
        .map_err(err)?;
    if res.status() == 429 {
        let wait = res
            .headers()
            .get("retry-after")
            .and_then(|v| v.to_str().ok()?.parse::<u64>().ok())
            .unwrap_or(60);
        #[cfg(test)]
        println!("{}: 429, retry in {wait}s", res.url().host_str().unwrap_or_default());
        RESUME.fetch_max(
            timestamp().saturating_add(wait.saturating_mul(1000)),
            Relaxed,
        );
    }
    Ok(res)
}
async fn token(http: &Client) -> Result<String> {
    if let Ok(value) = std::env::var("SPOTIFY_ACCESS_TOKEN") {
        if !value.is_empty() {
            return Ok(value);
        }
    }
    let mut cache = TOKEN.lock().await;
    if cache.1 > timestamp() {
        return Ok(cache.0.clone());
    }
    let (value, expires) = if let (Ok(id), Ok(secret)) = (
        std::env::var("SPOTIFY_CLIENT_ID"),
        std::env::var("SPOTIFY_CLIENT_SECRET"),
    ) {
        let data: Value = request(
            http.post("https://accounts.spotify.com/api/token")
                .basic_auth(id, Some(secret))
                .form(&[("grant_type", "client_credentials")]),
        )
        .await?
        .error_for_status()
        .map_err(err)?
        .json()
        .await
        .map_err(err)?;
        (
            text(&data, "access_token").to_owned(),
            timestamp() + data["expires_in"].as_u64().unwrap_or(3600).min(86400) * 1000,
        )
    } else {
        let mut result = None;
        for endpoint in [
            "https://open.spotify.com/embed/api/token",
            "https://open.spotify.com/get_access_token?reason=transport&productType=web_player",
        ] {
            let Ok(res) = request(
                http.get(endpoint)
                    .header("User-Agent", UA)
                    .header("Referer", "https://open.spotify.com/")
                    .header("Origin", "https://open.spotify.com"),
            )
            .await
            else {
                continue;
            };
            if !res.status().is_success() {
                continue;
            }
            if let Ok(data) = res.json::<Value>().await {
                let key = text(&data, "accessToken");
                if !key.is_empty() {
                    result = Some((
                        key.to_owned(),
                        data["accessTokenExpirationTimestampMs"]
                            .as_u64()
                            .unwrap_or(timestamp() + 1800000),
                    ));
                    break;
                }
            }
        }
        if result.is_none() && RESUME.load(Relaxed) > timestamp() {
            return Err(rate_limit_error());
        }
        result.ok_or("Spotify не выдал токен")?
    };
    if value.is_empty() {
        return Err("Нет токена Spotify".into());
    }
    *cache = (value.clone(), expires.saturating_sub(60000));
    Ok(value)
}
async fn api(http: &Client, path: &str, args: &[(&str, &str)]) -> Result<Value> {
    for attempt in 0..2 {
        let access = token(http).await?;
        let res = request(
            http.get(format!("https://api.spotify.com/v1/{path}"))
                .query(args)
                .bearer_auth(access),
        )
        .await?;
        if res.status() == 401 && attempt == 0 {
            TOKEN.lock().await.1 = 0;
            continue;
        }
        if res.status() == 429 {
            return Err(rate_limit_error());
        }
        if res.status() == 401 || res.status() == 403 {
            return Err(
                "Spotify отклонил доступ. Проверьте SPOTIFY_ACCESS_TOKEN или ключи приложения."
                    .into(),
            );
        }
        return res
            .error_for_status()
            .map_err(err)?
            .json()
            .await
            .map_err(err);
    }
    Err("Spotify отклонил запрос".into())
}
pub(super) async fn spotify(http: &Client, q: &str) -> Result<Value> {
    api(
        http,
        "search",
        &[
            ("q", q),
            ("type", "track"),
            ("limit", "10"),
            ("market", "US"),
        ],
    )
    .await
}

fn collect(v: &Value, out: &mut Vec<Value>, depth: u8) {
    if depth > 16 || out.len() >= 40 {
        return;
    }
    if !v["id"].is_null()
        && (v["title"].is_string() || v["name"].is_string())
        && (!v["artists"].is_null() || !v["artist"].is_null())
        && (v["durationMs"].is_number() || v["duration"].is_number() || v["type"] == "track")
    {
        let mut row = v.clone();
        if row["title"].is_null() {
            row["title"] = v["name"].clone()
        }
        if row["artists"].is_null() {
            row["artists"] = json!([v["artist"]])
        }
        if row["durationMs"].is_null() {
            row["durationMs"] = json!(v["duration"].as_u64().unwrap_or(0).saturating_mul(1000))
        }
        out.push(row);
        return;
    }
    match v {
        Value::Array(a) => {
            for item in a {
                collect(item, out, depth + 1)
            }
        }
        Value::Object(o) => {
            for item in o.values() {
                collect(item, out, depth + 1)
            }
        }
        _ => {}
    }
}
pub(super) async fn yandex(http: &Client, q: &str) -> Result<Value> {
    let mut out = Vec::new();
    if let Ok(data) = fetch(
        http,
        "https://api.music.yandex.net/search",
        &[("text", q), ("type", "track"), ("page", "0")],
    )
    .await
    {
        collect(&data["result"]["tracks"], &mut out, 0);
    }
    if out.is_empty() {
        let html = page(
            http.get("https://music.yandex.ru/search")
                .query(&[("text", q)])
                .header("Referer", "https://music.yandex.ru/")
                .header("Accept-Language", "ru-RU,ru;q=0.9"),
        )
        .await?;
        for script in html
            .split("<script")
            .filter(|s| s.contains("__STATE_PATCHES__"))
        {
            let script = script.split("</script>").next().unwrap_or("");
            for patch in script.split(".push(").skip(1) {
                if let Some(Ok(v)) = serde_json::Deserializer::from_str(patch)
                    .into_iter::<Value>()
                    .next()
                {
                    collect(&v, &mut out, 0)
                }
            }
        }
    }
    Ok(Value::Array(out))
}

pub(super) async fn lookup(http: &Client, id: &str) -> Result<Value> {
    let (prefix, key) = id.split_once(':').ok_or("Нет ID")?;
    if key.is_empty() || !key.bytes().all(|c| c.is_ascii_alphanumeric()) {
        return Err("Некорректный ID".into());
    }
    match prefix {
        "ym" | "ya" => {
            let data = fetch(
                http,
                &format!("https://api.music.yandex.net/tracks/{key}"),
                &[],
            )
            .await?;
            let row = &data["result"][0];
            Ok(
                json!({"artist":row["artists"][0]["name"],"title":row["title"],"duration":row["durationMs"].as_u64().unwrap_or(0)/1000}),
            )
        }
        "spotify" | "sp" => {
            let row = api(http, &format!("tracks/{key}"), &[]).await?;
            Ok(
                json!({"artist":row["artists"][0]["name"],"title":row["name"],"duration":row["duration_ms"].as_u64().unwrap_or(0)/1000}),
            )
        }
        _ => Err("Нет метаданных".into()),
    }
}
