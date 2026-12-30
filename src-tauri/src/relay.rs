//! Only native providers can mint audio URLs. Clients never supply upstream URLs or paths.
use axum::{
    body::Body,
    extract::{Path, State},
    http::{header::*, HeaderValue, Method, Request, StatusCode},
    response::Response,
    routing::get,
    Router,
};
use reqwest::{Client, Url};
use std::{
    collections::VecDeque,
    path::PathBuf,
    sync::{Arc, Mutex},
};
use tower_http::{
    cors::{Any, CorsLayer},
    services::ServeFile,
    set_header::SetResponseHeaderLayer,
};
use uuid::Uuid;

#[derive(Clone)]
pub enum Source {
    Youtube(Arc<crate::music::YoutubeStream>),
    Remote(Client, Url),
    Playlist(Client, Arc<[Url]>),
    Segments(Client, Arc<[(u64, Url)]>),
    Cached(PathBuf),
}

#[derive(Clone)]
pub struct Relay {
    base: String,
    entries: Arc<Mutex<VecDeque<(String, Source)>>>,
}

#[tauri::command]
pub fn relay_origin(relay: tauri::State<'_, Relay>) -> String {
    relay.base.trim_end_matches("/audio").to_owned()
}

impl Relay {
    pub fn start() -> std::io::Result<Self> {
        let listener = std::net::TcpListener::bind(("127.0.0.1", 0))?;
        listener.set_nonblocking(true)?;
        let relay = Self {
            base: format!("http://{}/audio", listener.local_addr()?),
            entries: Default::default(),
        };
        let router = relay.router();
        tauri::async_runtime::spawn(async move {
            let result = async {
                let listener = tokio::net::TcpListener::from_std(listener)?;
                axum::serve(listener, router).await
            }
            .await;
            if let Err(e) = result {
                eprintln!("Lotus relay: {e}");
            }
        });
        Ok(relay)
    }

    fn router(&self) -> Router {
        Router::new()
            .route("/audio/{id}", get(audio))
            .layer(SetResponseHeaderLayer::overriding(
                CACHE_CONTROL,
                HeaderValue::from_static("no-store"),
            ))
            .layer(
                CorsLayer::new()
                    .allow_origin(Any)
                    .allow_methods([Method::GET, Method::HEAD])
                    .allow_headers([RANGE, IF_RANGE])
                    .expose_headers([CONTENT_RANGE, CONTENT_LENGTH, ACCEPT_RANGES]),
            )
            .with_state(self.clone())
    }

    pub fn register(&self, source: Source) -> Result<String, String> {
        let key = Uuid::new_v4().to_string();
        let mut entries = self.entries.lock().map_err(|e| e.to_string())?;
        if entries.len() >= 64 {
            entries.pop_front();
        }
        entries.push_back((key.clone(), source));
        Ok(format!("{}/{key}", self.base))
    }
}

async fn audio(
    State(relay): State<Relay>,
    Path(key): Path<String>,
    req: Request<Body>,
) -> Result<Response, StatusCode> {
    let source = relay
        .entries
        .lock()
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?
        .iter()
        .find(|(k, _)| k == &key)
        .map(|(_, v)| v.clone())
        .ok_or(StatusCode::NOT_FOUND)?;
    let (client, url, renewable) = match source {
        Source::Cached(path) => {
            let mut file = ServeFile::new(path);
            let result = file
                .try_call(req)
                .await
                .map_err(|_| StatusCode::NOT_FOUND)?;
            return Ok(result.map(Body::new));
        }
        Source::Segments(client, parts) => return segmented(client, parts, req, "audio/mpeg"),
        Source::Playlist(client, urls) => {
            if req.uri().query() == Some("feed") && req.method() == Method::GET {
                return progressive(client, urls);
            }
            let parts = index_parts(&client, &urls)
                .await
                .ok_or(StatusCode::BAD_GATEWAY)?;
            return segmented(client, parts.into(), req, "audio/mp4");
        }
        Source::Remote(client, url) => (client, url, None),
        Source::Youtube(stream) => (
            stream.connection.http.clone(),
            stream.url().await,
            Some(stream),
        ),
    };
    let (parts, _) = req.into_parts();
    let head = parts.method == Method::HEAD;
    let request = |url: Url| {
        let mut upstream = client
            .request(parts.method.clone(), url)
            .header(ACCEPT_ENCODING, "identity");
        for name in [RANGE, IF_RANGE] {
            if let Some(value) = parts.headers.get(&name) {
                upstream = upstream.header(name, value.clone());
            }
        }
        upstream.send()
    };
    let mut incoming = request(url.clone())
        .await
        .map_err(|_| StatusCode::BAD_GATEWAY)?;
    if matches!(incoming.status().as_u16(), 403 | 410) {
        if let Some(stream) = renewable {
            let fresh = stream
                .renew(&url)
                .await
                .map_err(|_| StatusCode::BAD_GATEWAY)?;
            incoming = request(fresh).await.map_err(|_| StatusCode::BAD_GATEWAY)?;
        }
    }
    let mut out = Response::builder().status(incoming.status());
    for name in [
        CONTENT_TYPE,
        CONTENT_LENGTH,
        CONTENT_RANGE,
        ACCEPT_RANGES,
        ETAG,
        LAST_MODIFIED,
        CONTENT_ENCODING,
    ] {
        if let Some(value) = incoming.headers().get(&name) {
            out = out.header(name, value.clone());
        }
    }
    // Backpressure and cancellation propagate from the WebView to reqwest.
    let body = if head {
        Body::empty()
    } else {
        Body::from_stream(incoming.bytes_stream())
    };
    out.body(body).map_err(|_| StatusCode::BAD_GATEWAY)
}

fn range(raw: &str, total: u64) -> Option<(u64, u64)> {
    let (a, b) = raw.strip_prefix("bytes=")?.split_once('-')?;
    if a.is_empty() {
        let n = b.parse::<u64>().ok()?;
        return (n > 0).then_some((total.saturating_sub(n), total));
    }
    let start = a.parse::<u64>().ok()?;
    let end = if b.is_empty() {
        total
    } else {
        b.parse::<u64>().ok()?.saturating_add(1).min(total)
    };
    (start < end).then_some((start, end))
}

// Fetch at most two responses ahead. Dropping the WebView request drops
// the outstanding futures too. The init segment must precede all media data.
fn progressive(client: Client, urls: Arc<[Url]>) -> Result<Response, StatusCode> {
    use futures_util::{stream, StreamExt, TryStreamExt};
    use std::io::Error;
    let parts = stream::iter(0..urls.len())
        .map(move |i| {
            let request = client
                .get(urls[i].clone())
                .header(ACCEPT_ENCODING, "identity");
            async move {
                let response = request.send().await.map_err(Error::other)?;
                if response.status() != StatusCode::OK {
                    return Err(Error::other("fragment unavailable"));
                }
                let expected = response.content_length();
                Ok(stream::try_unfold(
                    (response, 0u64),
                    move |(mut response, size)| async move {
                        match response.chunk().await.map_err(Error::other)? {
                            Some(chunk) => {
                                let next = size + chunk.len() as u64;
                                if next > 8388608 {
                                    return Err(Error::other("fragment too large"));
                                }
                                Ok(Some((chunk, (response, next))))
                            }
                            None if size == 0 || expected.is_some_and(|n| n != size) => {
                                Err(Error::other("incomplete fragment"))
                            }
                            None => Ok(None),
                        }
                    },
                ))
            }
        })
        .buffered(2)
        .try_flatten();
    Response::builder()
        .header(CONTENT_TYPE, "audio/mp4")
        .body(Body::from_stream(parts))
        .map_err(|_| StatusCode::BAD_GATEWAY)
}

async fn index_parts(http: &Client, urls: &[Url]) -> Option<Vec<(u64, Url)>> {
    use futures_util::{stream, StreamExt, TryStreamExt};
    use std::time::Duration;
    let mut parts: Vec<_> = stream::iter(urls.iter().cloned())
        .map(|url: Url| async move {
            let response = http
                .head(url.clone())
                .timeout(Duration::from_secs(5))
                .send()
                .await
                .map_err(|_| "fragment unavailable")?
                .error_for_status()
                .map_err(|_| "fragment unavailable")?;
            let size = response
                .headers()
                .get("content-length")
                .and_then(|h| h.to_str().ok())
                .and_then(|s| s.parse::<u64>().ok())
                .filter(|s| (1..=8388608).contains(s))
                .ok_or("Invalid fragment size")?;
            Ok::<_, String>((size, url))
        })
        .buffered(8)
        .try_collect()
        .await
        .ok()?;
    let mut offset = 0;
    for (size, _) in &mut parts {
        offset += *size;
        *size = offset;
    }
    Some(parts)
}

fn segmented(
    client: Client,
    parts: Arc<[(u64, Url)]>,
    req: Request<Body>,
    mime: &str,
) -> Result<Response, StatusCode> {
    let total = parts.last().ok_or(StatusCode::BAD_GATEWAY)?.0;
    let mut out = Response::builder()
        .header(ACCEPT_RANGES, "bytes")
        .header(CONTENT_TYPE, mime);
    let (start, end) = if let Some(value) = req.headers().get(RANGE) {
        let Some((a, b)) = value.to_str().ok().and_then(|s| range(s, total)) else {
            return out
                .status(416)
                .header(CONTENT_RANGE, format!("bytes */{total}"))
                .body(Body::empty())
                .map_err(|_| StatusCode::BAD_GATEWAY);
        };
        out = out
            .status(206)
            .header(CONTENT_RANGE, format!("bytes {a}-{}/{total}", b - 1));
        (a, b)
    } else {
        (0, total)
    };
    let body = if req.method() == Method::HEAD {
        Body::empty()
    } else {
        // Forward the first bytes immediately, even when the rest of the same
        // segment hasn't arrived. Dropping this stream also drops the upstream.
        let index = parts.partition_point(|p| p.0 <= start);
        Body::from_stream(futures_util::stream::try_unfold(
            (index, None::<reqwest::Response>, 0u64),
            move |(mut i, mut upstream, mut offset)| {
                let client = client.clone();
                let parts = parts.clone();
                async move {
                    use std::io::Error;
                    loop {
                        let Some((limit, url)) = parts.get(i) else {
                            return Ok::<_, Error>(None);
                        };
                        let base = if i == 0 { 0 } else { parts[i - 1].0 };
                        if base >= end {
                            return Ok(None);
                        }
                        if upstream.is_none() {
                            let len = limit
                                .checked_sub(base)
                                .filter(|n| (1..=8 * 1024 * 1024).contains(n))
                                .ok_or_else(|| Error::other("invalid segment length"))?;
                            let response = client
                                .get(url.clone())
                                .header(ACCEPT_ENCODING, "identity")
                                .send()
                                .await
                                .and_then(|r| r.error_for_status())
                                .map_err(Error::other)?;
                            if response.content_length().is_some_and(|size| size != len) {
                                return Err(Error::other("bad segment size"));
                            }
                            offset = base;
                            upstream = Some(response);
                        }
                        let response = upstream.as_mut().unwrap();
                        let Some(bytes) = response.chunk().await.map_err(Error::other)? else {
                            return Err(Error::other("short segment"));
                        };
                        let from = offset;
                        offset += bytes.len() as u64;
                        if offset > *limit {
                            return Err(Error::other("bad segment size"));
                        }
                        if offset == *limit || offset >= end {
                            upstream = None;
                            i += 1;
                        }
                        let a = start.max(from);
                        let b = end.min(offset);
                        if a < b {
                            return Ok(Some((
                                bytes.slice((a - from) as usize..(b - from) as usize),
                                (i, upstream, offset),
                            )));
                        }
                    }
                }
            },
        ))
    };
    out.header(CONTENT_LENGTH, end - start)
        .body(body)
        .map_err(|_| StatusCode::BAD_GATEWAY)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[tokio::test]
    #[ignore = "requires local audio files and Chrome"]
    async fn local_recording_player() {
        let input = std::env::var("LOTUS_QA_FILES").expect("JSON list of local audio paths");
        let files: Vec<PathBuf> = serde_json::from_str(&input).unwrap();
        let relay = Relay::start().unwrap();
        let urls: Vec<_> = files
            .into_iter()
            .enumerate()
            .filter_map(|(i, path)| {
                if !crate::storage_info::playable(&path) {
                    println!("Input {} rejected as incomplete", i + 1);
                    return None;
                }
                println!("Input {} ready", i + 1);
                Some(relay.register(Source::Cached(path)).unwrap())
            })
            .collect();
        let status = std::process::Command::new("node")
            .current_dir(
                std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
                    .parent()
                    .unwrap(),
            )
            .env("LOTUS_QA_URLS", serde_json::to_string(&urls).unwrap())
            .arg("scripts/test-recording-playback.cjs")
            .status()
            .unwrap();
        assert!(status.success());
    }
    #[tokio::test]
    async fn relay_ranges() {
        let tmp = tempfile::tempdir().unwrap();
        let path = tmp.path().join("sample.audio");
        std::fs::write(&path, b"0123456789").unwrap();
        let client = Client::builder().no_proxy().build().unwrap();
        let relay = Relay::start().unwrap();
        let local = relay.register(Source::Cached(path)).unwrap();
        // Chain two handles to exercise the remote streaming path without internet.
        let url = relay
            .register(Source::Remote(client.clone(), local.parse().unwrap()))
            .unwrap();
        let res = client
            .get(&url)
            .header(RANGE, "bytes=2-5")
            .send()
            .await
            .unwrap();
        assert_eq!(res.status(), 206);
        assert_eq!(res.headers()[CONTENT_RANGE], "bytes 2-5/10");
        assert_eq!(res.headers()[ACCESS_CONTROL_ALLOW_ORIGIN], "*");
        assert_eq!(res.headers()[CACHE_CONTROL], "no-store");
        assert_eq!(res.bytes().await.unwrap().as_ref(), b"2345");
        assert_eq!(
            client.head(&url).send().await.unwrap().headers()[CONTENT_LENGTH],
            "10"
        );
        assert_eq!(
            client
                .get(&url)
                .header(RANGE, "bytes=20-")
                .send()
                .await
                .unwrap()
                .status(),
            416
        );
        assert_eq!(std::fs::read_dir(tmp.path()).unwrap().count(), 1);
    }
}

#[cfg(test)]
mod segmented_tests {
    use super::*;
    #[tokio::test]
    async fn first_chunk_does_not_wait_for_segment_end() {
        use axum::body::Bytes;
        use futures_util::{stream, StreamExt};
        use std::{convert::Infallible, time::Duration};
        let gate = Arc::new(tokio::sync::Notify::new());
        let release = gate.clone();
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let url = format!("http://{}/part", listener.local_addr().unwrap());
        let router = Router::new().route(
            "/part",
            get(move || {
                let gate = gate.clone();
                async move {
                    let first =
                        stream::once(async { Ok::<_, Infallible>(Bytes::from_static(b"01234")) });
                    let rest = stream::once(async move {
                        gate.notified().await;
                        Ok::<_, Infallible>(Bytes::from_static(b"56789"))
                    });
                    Body::from_stream(first.chain(rest))
                }
            }),
        );
        let upstream = tokio::spawn(async move { axum::serve(listener, router).await.unwrap() });
        let client = Client::builder().no_proxy().build().unwrap();
        let relay = Relay::start().unwrap();
        let url = relay
            .register(Source::Segments(
                client.clone(),
                vec![(10, url.parse().unwrap())].into(),
            ))
            .unwrap();
        let mut response = client
            .get(url)
            .header(RANGE, "bytes=2-7")
            .timeout(Duration::from_secs(3))
            .send()
            .await
            .unwrap();
        let prefix = tokio::time::timeout(Duration::from_secs(1), response.chunk())
            .await
            .unwrap()
            .unwrap()
            .unwrap();
        assert_eq!(&prefix[..], b"234");
        release.notify_one();
        assert_eq!(response.text().await.unwrap(), "567");
        upstream.abort();
    }

    #[tokio::test]
    async fn playlist_first_bytes_without_head_or_tail() {
        let gate = Arc::new(tokio::sync::Notify::new());
        let release = gate.clone();
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let base = format!("http://{}", listener.local_addr().unwrap());
        let router = Router::new()
            .route(
                "/one",
                get(|| async { "init" }).head(|| async { StatusCode::FORBIDDEN }),
            )
            .route(
                "/two",
                get(move || {
                    let gate = gate.clone();
                    async move {
                        gate.notified().await;
                        "audio"
                    }
                }),
            );
        let upstream = tokio::spawn(async move { axum::serve(listener, router).await.unwrap() });
        let client = Client::builder().no_proxy().build().unwrap();
        let url = Relay::start()
            .unwrap()
            .register(Source::Playlist(
                client.clone(),
                vec![
                    format!("{base}/one").parse().unwrap(),
                    format!("{base}/two").parse().unwrap(),
                ]
                .into(),
            ))
            .unwrap();
        let mut res = client
            .get(format!("{url}?feed"))
            .timeout(std::time::Duration::from_secs(3))
            .send()
            .await
            .unwrap();
        assert_eq!(res.chunk().await.unwrap().unwrap(), "init");
        release.notify_one();
        assert_eq!(res.text().await.unwrap(), "audio");
        upstream.abort();
    }

    #[tokio::test]
    async fn cross_segment_seek() {
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let base = format!("http://{}", listener.local_addr().unwrap());
        let router = Router::new()
            .route("/one", get(|| async { "01234" }))
            .route("/two", get(|| async { "56789" }));
        let upstream = tokio::spawn(async move { axum::serve(listener, router).await.unwrap() });
        let client = Client::builder().no_proxy().build().unwrap();
        let relay = Relay::start().unwrap();
        let url = relay
            .register(Source::Segments(
                client.clone(),
                vec![
                    (5, format!("{base}/one").parse().unwrap()),
                    (10, format!("{base}/two").parse().unwrap()),
                ]
                .into(),
            ))
            .unwrap();
        for (range, expected) in [
            ("bytes=3-6", "3456"),
            ("bytes=5-", "56789"),
            ("bytes=-2", "89"),
        ] {
            let res = client.get(&url).header(RANGE, range).send().await.unwrap();
            assert_eq!(res.status(), 206);
            assert_eq!(res.text().await.unwrap(), expected);
        }
        assert_eq!(
            client.head(&url).send().await.unwrap().headers()[CONTENT_LENGTH],
            "10"
        );
        assert_eq!(
            client
                .get(&url)
                .header(RANGE, "bytes=10-")
                .send()
                .await
                .unwrap()
                .status(),
            416
        );
        upstream.abort();
    }
}
