use reqwest::{Client, Proxy};
use serde::Deserialize;
use serde_json::{json, Value};
use std::time::{Duration, Instant};

#[derive(Deserialize)]
pub struct Route {
    mode: String,
    #[serde(default)]
    host: String,
    #[serde(default)]
    port: u16,
}

#[derive(Clone)]
pub struct Connection {
    pub http: Client,
    pub proxy: Option<String>,
}

impl std::ops::Deref for Connection {
    type Target = Client;
    fn deref(&self) -> &Client {
        &self.http
    }
}

pub fn client(route: Option<&Route>) -> Result<Connection, String> {
    let mut proxy_url = None;
    let builder = Client::builder()
        .user_agent("Lotus/2.1.0")
        .read_timeout(Duration::from_secs(30))
        .connect_timeout(Duration::from_secs(8))
        .pool_idle_timeout(Duration::from_secs(90))
        .pool_max_idle_per_host(4);
    let builder = match route {
        None => builder,
        Some(r) => match r.mode.as_str() {
            "system" => builder,
            "direct" => {
                proxy_url = Some(String::new());
                builder.no_proxy()
            }
            "http" | "socks5" => {
                if r.port == 0
                    || r.host.is_empty()
                    || r.host.len() > 253
                    || !r
                        .host
                        .bytes()
                        .all(|c| c.is_ascii_alphanumeric() || c == b'.' || c == b'-')
                {
                    return Err("Проверь адрес и порт прокси".into());
                }
                let scheme = if r.mode == "http" { "http" } else { "socks5h" };
                let address = format!("{scheme}://{}:{}", r.host, r.port);
                let proxy = Proxy::all(&address).map_err(|e| e.to_string())?;
                proxy_url = Some(address);
                builder.no_proxy().proxy(proxy)
            }
            _ => return Err("Неизвестный тип соединения".into()),
        },
    };
    Ok(Connection {
        http: builder.build().map_err(|e| e.to_string())?,
        proxy: proxy_url,
    })
}

#[tauri::command]
pub async fn test_route(route: Route) -> Result<Vec<Value>, String> {
    let http = client(Some(&route))?;
    let mut results = Vec::new();
    for host in ["soundcloud.com", "music.yandex.ru", "open.spotify.com"] {
        let start = Instant::now();
        let response = http
            .head(format!("https://{host}/"))
            .timeout(Duration::from_secs(8))
            .send()
            .await;
        let status = response.map(|r| r.status().as_u16()).unwrap_or_default();
        results.push(json!({"host":host,"status":status,"ms":start.elapsed().as_millis() as u64}));
    }
    Ok(results)
}
