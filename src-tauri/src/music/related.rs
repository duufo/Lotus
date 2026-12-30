use super::*;
use futures_util::{stream, StreamExt};
use std::collections::HashSet;

fn artist_id(data: &Value, name: &str) -> Option<u64> {
    let key = words(name);
    rows(&data["data"])
        .iter()
        .find(|a| words(text(a, "name")) == key)?["id"]
        .as_u64()
}

// Only request names. Track IDs and artwork must come from the user's enabled catalogs.
async fn neighbours(http: &Client, name: &str) -> Result<Vec<String>> {
    let data = fetch(
        http,
        "https://api.deezer.com/search/artist",
        &[("q", name), ("limit", "5")],
    )
    .await?;
    let Some(id) = artist_id(&data, name) else {
        return Ok(vec![]);
    };
    let data = fetch(
        http,
        &format!("https://api.deezer.com/artist/{id}/related"),
        &[("limit", "10")],
    )
    .await?;
    Ok(rows(&data["data"])
        .iter()
        .filter_map(|row| {
            let v = text(row, "name").trim();
            (!v.is_empty() && v.len() <= 200).then(|| v.to_owned())
        })
        .collect())
}

pub(super) async fn lookup(http: &Client, names: Vec<String>) -> Value {
    let mut seen = HashSet::new();
    let seeds: Vec<_> = names
        .into_iter()
        .map(|name| name.trim().to_owned())
        .filter(|name| !name.is_empty() && name.len() <= 200 && seen.insert(name.to_lowercase()))
        .take(4)
        .collect();
    let groups = stream::iter(seeds)
        .map(|name| async move {
            let list = tokio::time::timeout(Duration::from_millis(2400), neighbours(http, &name))
                .await
                .ok()
                .and_then(Result::ok)
                .unwrap_or_default();
            (name, list)
        })
        .buffered(4)
        .collect::<Vec<_>>()
        .await;
    let mut artists = vec![];
    let mut links = serde_json::Map::new();
    for i in 0..10 {
        for (seed, list) in &groups {
            if let Some(name) = list.get(i) {
                if seen.insert(name.to_lowercase()) {
                    artists.push(name);
                    links.insert(name.clone(), json!(seed));
                }
            }
        }
    }
    json!({"artists":artists,"relatedTo":links,"tracks":[]})
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn exact_seed() {
        let list = json!({"data":[{"name":"Band tribute","id":9},{"name":"BAND","id":5}]});
        assert_eq!(artist_id(&list, "band"), Some(5));
        assert_eq!(artist_id(&list, "ban"), None);
    }

    #[tokio::test]
    #[ignore = "metadata only, needs network"]
    async fn live_neighbours() {
        let http = crate::network::client(None).unwrap();
        let data = lookup(&http, vec!["Queen".into(), "Muse".into()]).await;
        println!("{}", data);
        assert!(rows(&data["artists"]).len() >= 4);
    }
}
