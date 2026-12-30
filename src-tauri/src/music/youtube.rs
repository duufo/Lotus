use super::*;
use futures_util::{stream::FuturesUnordered, StreamExt};

#[derive(Clone)]
struct Instance {
    base: Url,
    inv: bool,
    proxy: String,
}
fn instances() -> Vec<Instance> {
    let mut out = Vec::new();
    if let Ok(raw) = std::env::var("LOTUS_PIPED_API") {
        if let Ok(base) = Url::parse(&raw) {
            if base.scheme() == "https" && base.username().is_empty() && base.password().is_none() {
                out.push(Instance {
                    base,
                    inv: false,
                    proxy: std::env::var("LOTUS_PIPED_PROXY_HOST").unwrap_or_default(),
                });
            }
        }
    }
    for (url, proxy) in [
        ("https://pipedapi.kavin.rocks", "pipedproxy.kavin.rocks"),
        ("https://inv.nadeko.net", ""),
        ("https://pipedapi.adminforge.de", "pipedproxy.adminforge.de"),
        ("https://yewtu.be", ""),
    ] {
        out.push(Instance {
            base: Url::parse(url).unwrap(),
            inv: proxy.is_empty(),
            proxy: proxy.into(),
        });
    }
    out
}
fn video_id(id: &str) -> bool {
    id.len() == 11
        && id
            .bytes()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, b'-' | b'_'))
}
fn map(row: &Value, inv: bool) -> Option<Value> {
    let (id, by, len) = if inv {
        (text(row, "videoId"), text(row, "author"), "lengthSeconds")
    } else {
        let url = Url::parse("https://www.youtube.com")
            .ok()?
            .join(text(row, "url"))
            .ok()?;
        let id = url.query_pairs().find(|p| p.0 == "v")?.1.into_owned();
        return track(row, &id, text(row, "uploaderName"), "duration");
    };
    track(row, id, by, len)
}
fn track(row: &Value, id: &str, by: &str, len: &str) -> Option<Value> {
    if !video_id(id) || by.is_empty() || text(row, "title").is_empty() || row[len].as_u64()? == 0 {
        return None;
    }
    let mut item = json!({"id":format!("yt:{id}"),"title":row["title"],"artist":by.trim_end_matches(" - Topic"),"duration":row[len],"source":"youtube","sourceUrl":format!("https://www.youtube.com/watch?v={id}"),"artwork":format!("https://i.ytimg.com/vi/{id}/hqdefault.jpg"),"addedAt":timestamp()});
    if let Some(views) = row["viewCount"].as_u64().or_else(||row["views"].as_u64()) {
        item["views"] = json!(views);
    }
    Some(item)
}
impl Instance {
    async fn get(&self, http: &Client, path: &str, args: &[(&str, &str)]) -> Option<Value> {
        let url = self.base.join(path).ok()?;
        http.get(url)
            .query(args)
            .timeout(Duration::from_secs(5))
            .send()
            .await
            .ok()?
            .error_for_status()
            .ok()?
            .json()
            .await
            .ok()
    }
    fn formats(&self, data: &Value, quality: &str) -> Vec<Url> {
        let preferred: u64 = match quality {
            "low" => 64000,
            "medium" => 128000,
            _ => 256000,
        };
        let mut candidates = Vec::new();
        for row in rows(
            &data[if self.inv {
                "adaptiveFormats"
            } else {
                "audioStreams"
            }],
        ) {
            if self.inv && !text(row, "type").starts_with("audio/") {
                continue;
            }
            let Ok(url) = self.base.join(text(row, "url")) else {
                continue;
            };
            let Some(host) = url.host_str() else { continue };
            if text(row, "url").is_empty()
                || url.scheme() != "https"
                || url.port() != self.base.port()
                || !url.username().is_empty()
                || url.password().is_some()
                || !(Some(host) == self.base.host_str()
                    || host == self.proxy
                    || host.ends_with(".googlevideo.com"))
            {
                continue;
            }
            let rate = row["bitrate"]
                .as_u64()
                .or_else(|| text(row, "bitrate").parse().ok())
                .unwrap_or_default();
            candidates.push((preferred.abs_diff(rate), url));
        }
        candidates.sort_by_key(|v| v.0);
        candidates.into_iter().map(|v| v.1).collect()
    }
}

async fn first<T, F: std::future::Future<Output = Option<T>>>(
    make: impl Fn(Instance) -> F,
) -> Result<T> {
    let mut pending = FuturesUnordered::new();
    for (i, node) in instances().into_iter().enumerate() {
        let task = make(node);
        pending.push(async move {
            tokio::time::sleep(Duration::from_millis(i as u64 * 350)).await;
            task.await
        });
    }
    while let Some(answer) = pending.next().await {
        if let Some(value) = answer {
            return Ok(value);
        }
    }
    Err("Нет ответа от Piped/Invidious".into())
}

mod innertube;
mod ytdlp;
pub(super) use ytdlp::import_playlist;
fn google_audio(url: &Url) -> bool {
    url.scheme() == "https"
        && url.port().is_none()
        && url.username().is_empty()
        && url.password().is_none()
        && url
            .host_str()
            .is_some_and(|h| h.ends_with(".googlevideo.com"))
}

pub(crate) struct YoutubeStream {
    pub connection: Connection,
    id: String,
    current: tokio::sync::Mutex<Url>,
}

fn param(url: &Url, key: &str) -> Option<u64> {
    url.query_pairs().find(|(k, _)| k == key)?.1.parse().ok()
}

impl YoutubeStream {
    fn source(connection: &Connection, id: &str, url: Url) -> Source {
        Source::Youtube(std::sync::Arc::new(Self {
            connection: connection.clone(),
            id: id.to_owned(),
            current: tokio::sync::Mutex::new(url),
        }))
    }
    pub async fn url(&self) -> Url {
        self.current.lock().await.clone()
    }

    // Concurrent seeks share one renewal. Never resume a byte range in a different encoding.
    pub async fn renew(&self, failed: &Url) -> Result<Url> {
        let mut current = self.current.lock().await;
        if *current == *failed {
            let format = param(failed, "itag").ok_or("Нет формата YouTube")?;
            let length = param(failed, "clen").ok_or("Нет длины YouTube")?;
            let fresh =
                match innertube::direct(&self.connection, &self.id, "high", Some(format)).await {
                    Some(url) => url,
                    None => ytdlp::direct(&self.connection, &self.id, &format.to_string()).await?,
                };
            if param(&fresh, "itag") != Some(format) || param(&fresh, "clen") != Some(length) {
                return Err("Изменился формат YouTube".into());
            }
            *current = fresh;
        }
        Ok(current.clone())
    }
}

pub(super) async fn search(http: &Connection, q: &str) -> Result<Vec<Value>> {
    let native = async {
        innertube::search(http, q)
            .await
            .ok_or_else(|| "YouTube unavailable".to_string())
    };
    futures_util::future::select_ok(vec![
        Box::pin(native) as futures_util::future::BoxFuture<'_, _>,
        Box::pin(public_search(http, q)) as futures_util::future::BoxFuture<'_, _>,
        // Avoid launching a helper process on every keystroke.
        Box::pin(async {
            tokio::time::sleep(Duration::from_millis(850)).await;
            ytdlp::search(http, q).await
        }),
    ])
    .await
    .map(|(items, _)| items)
}

async fn public_search(http: &Client, q: &str) -> Result<Vec<Value>> {
    first(|node| async move {
        let data = if node.inv {
            node.get(http, "/api/v1/search", &[("q", q), ("type", "video")])
                .await?
        } else {
            node.get(http, "/search", &[("q", q), ("filter", "music_songs")])
                .await?
        };
        let list = if node.inv { &data } else { &data["items"] };
        let items: Vec<_> = rows(list)
            .iter()
            .filter_map(|r| map(r, node.inv))
            .take(24)
            .collect();
        (!items.is_empty()).then_some(items)
    })
    .await
}
pub(super) async fn resolve(
    http: &Connection,
    id: &str,
    quality: &str,
) -> Result<(Source, &'static str)> {
    if !video_id(id) {
        return Err("Некорректный ID YouTube".into());
    }
    let native = async {
        innertube::direct(http, id, quality, None)
            .await
            .map(|url| (YoutubeStream::source(http, id, url), "YouTube / InnerTube"))
            .ok_or_else(|| "YouTube unavailable".to_string())
    };
    let public = first(|node| async move {
        let data = if node.inv {
            node.get(http, &format!("/api/v1/videos/{id}"), &[("local", "true")])
                .await?
        } else {
            node.get(http, &format!("/streams/{id}"), &[]).await?
        };
        for url in node.formats(&data, quality).into_iter().take(2) {
            if probe(http, &url).await {
                return Some((
                    Source::Remote(http.http.clone(), url),
                    if node.inv {
                        "YouTube / Invidious"
                    } else {
                        "YouTube / Piped"
                    },
                ));
            }
        }
        None
    });
    futures_util::future::select_ok(vec![
        Box::pin(native) as futures_util::future::BoxFuture<'_, _>,
        Box::pin(public) as futures_util::future::BoxFuture<'_, _>,
        Box::pin(ytdlp::resolve(http, id, quality)),
    ])
    .await
    .map(|(stream, _)| stream)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn youtube_variants_and_quality() {
        let a=map(&json!({"url":"/watch?v=abcde123456","uploaderName":"Band - Topic","title":"Song","duration":180}),false).unwrap();
        let b = map(
            &json!({"videoId":"abcde123456","author":"Band","title":"Song","lengthSeconds":180}),
            true,
        )
        .unwrap();
        assert_eq!(a["id"], "yt:abcde123456");
        assert_eq!(a["artist"], b["artist"]);
        let node = Instance {
            base: "https://example.org".parse().unwrap(),
            proxy: String::new(),
            inv: true,
        };
        let data = json!({"adaptiveFormats":[
 {"type":"audio/mp4","bitrate":"64000","url":"/low"},
 {"type":"audio/mp4","bitrate":"256000","url":"/high"},
 {"type":"audio/webm","bitrate":"128000","url":"https://localhost/bad"},
 {"type":"video/webm","bitrate":"128000","url":"/video"}]});
        assert_eq!(node.formats(&data, "medium").len(), 2);
        assert_eq!(node.formats(&data, "high")[0].path(), "/high");
        assert_eq!(node.formats(&data, "low")[0].path(), "/low");
    }
}
