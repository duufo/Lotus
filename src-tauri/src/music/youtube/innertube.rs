use super::*;

#[derive(Clone, Copy)]
enum Mobile {
    Ios,
    Android,
}

impl Mobile {
    async fn call(self, http: &Client, method: &str, mut body: Value) -> Option<Value> {
        let (code, version, agent, mut client) = match self {
            Self::Ios => (
                "5",
                "20.10.4",
                "com.google.ios.youtube/20.10.4 (iPhone16,2; U; CPU iOS 18_3_2 like Mac OS X;)",
                json!({"clientName":"IOS","deviceModel":"iPhone16,2","osName":"iPhone","osVersion":"18.3.2.22D82"}),
            ),
            Self::Android => (
                "3",
                "20.10.38",
                "com.google.android.youtube/20.10.38 (Linux; U; Android 14) gzip",
                json!({"clientName":"ANDROID","androidSdkVersion":34,"osName":"Android","osVersion":"14"}),
            ),
        };
        client["clientVersion"] = json!(version);
        client["userAgent"] = json!(agent);
        client["hl"] = json!("en");
        body["context"] = json!({"client":client});
        http.post(format!(
            "https://youtubei.googleapis.com/youtubei/v1/{method}?prettyPrint=false"
        ))
        .header("User-Agent", agent)
        .header("X-YouTube-Client-Name", code)
        .header("X-YouTube-Client-Version", version)
        .json(&body)
        .timeout(Duration::from_secs(3))
        .send()
        .await
        .ok()?
        .error_for_status()
        .ok()?
        .json()
        .await
        .ok()
    }
}

fn label(v: &Value) -> &str {
    v["simpleText"]
        .as_str()
        .unwrap_or_else(|| text(&v["runs"][0], "text"))
}

fn entry(item: &Value) -> Option<Value> {
    let row = item
        .get("compactVideoRenderer")
        .or_else(|| item.get("videoRenderer"))?;
    let seconds = label(&row["lengthText"])
        .split(':')
        .try_fold(0u64, |sum, part| {
            sum.checked_mul(60)?.checked_add(part.parse().ok()?)
        })?;
    let by = label(&row["shortBylineText"]);
    let artist = if by.is_empty() {
        label(&row["longBylineText"])
    } else {
        by
    };
    track(
        &json!({"title":label(&row["title"]),"duration":seconds}),
        text(row, "videoId"),
        artist,
        "duration",
    )
}

pub(super) async fn search(http: &Client, q: &str) -> Option<Vec<Value>> {
    let data = Mobile::Android
        .call(http, "search", json!({"query":q}))
        .await?;
    let items: Vec<_> = rows(&data["contents"]["sectionListRenderer"]["contents"])
        .iter()
        .flat_map(|group| rows(&group["itemSectionRenderer"]["contents"]))
        .filter_map(entry)
        .take(24)
        .collect();
    (!items.is_empty()).then_some(items)
}

fn formats(data: &Value, quality: &str, itag: Option<u64>) -> Vec<Url> {
    let target: u64 = match quality {
        "low" => 64000,
        "medium" => 128000,
        _ => 256000,
    };
    let mut candidates = Vec::new();
    for f in rows(&data["streamingData"]["adaptiveFormats"]) {
        if !text(f, "mimeType").starts_with("audio/")
            || f["audioTrack"]["audioIsDefault"] == false
            || itag.is_some_and(|tag| f["itag"].as_u64() != Some(tag))
        {
            continue;
        }
        let Ok(url) = Url::parse(text(f, "url")) else {
            continue;
        };
        if !google_audio(&url) {
            continue;
        }
        let rate = f["bitrate"].as_u64().unwrap_or_default();
        candidates.push((target.abs_diff(rate), url));
    }
    candidates.sort_by_key(|x| x.0);
    candidates.into_iter().map(|x| x.1).collect()
}

// The first valid CDN response wins. A successful player JSON alone is insufficient.
pub(super) async fn direct(
    http: &Client,
    id: &str,
    quality: &str,
    itag: Option<u64>,
) -> Option<Url> {
    if !video_id(id) {
        return None;
    }
    let mut attempts = FuturesUnordered::new();
    for client in [Mobile::Ios, Mobile::Android] {
        attempts.push(async move {
            let data = client.call(http, "player", json!({"videoId":id})).await?;
            if data["playabilityStatus"]["status"] != "OK" {
                return None;
            }
            for url in formats(&data, quality, itag).into_iter().take(2) {
                if probe(http, &url).await {
                    return Some(url);
                }
            }
            None
        });
    }
    tokio::time::timeout(Duration::from_secs(5), async {
        while let Some(answer) = attempts.next().await {
            if answer.is_some() {
                return answer;
            }
        }
        None
    })
    .await
    .ok()
    .flatten()
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn compact_search() {
        let item = json!({"compactVideoRenderer":{"videoId":"6wv84OUmnwg","title":{"runs":[{"text":"Key"}]},"shortBylineText":{"runs":[{"text":"C418"}]},"lengthText":{"runs":[{"text":"1:05"}]}}});
        let result = entry(&item).unwrap();
        assert_eq!(result["duration"], 65);
        assert_eq!(result["id"], "yt:6wv84OUmnwg");
    }
    #[test]
    fn only_direct_audio() {
        let data = json!({"streamingData":{"adaptiveFormats":[
 {"itag":140,"mimeType":"audio/mp4","bitrate":128000,"url":"https://a.googlevideo.com/medium"},
 {"itag":251,"mimeType":"audio/webm","bitrate":160000,"url":"https://b.googlevideo.com/high"},
 {"mimeType":"audio/mp4","signatureCipher":"opaque"},
 {"mimeType":"audio/mp4","url":"https://localhost/a"},
 {"mimeType":"video/mp4","url":"https://a.googlevideo.com/video"}]}});
        assert_eq!(formats(&data, "medium", None).len(), 2);
        assert_eq!(formats(&data, "high", None)[0].path(), "/high");
        assert_eq!(formats(&data, "high", Some(140))[0].path(), "/medium");
    }
}
