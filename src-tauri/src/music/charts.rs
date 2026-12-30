//! Public Apple Music chart metadata only. No account or listener data is sent.
use super::*;
use futures_util::{stream, StreamExt};
use std::collections::{HashMap, HashSet};

const MARKETS: [&str; 12] = [
    "us", "ru", "gb", "br", "jp", "de", "kz", "mx", "kr", "fr", "in", "za",
];

fn genre(item: &Value) -> &str {
    for tag in rows(&item["genres"]) {
        let name = match text(tag, "genreId") {
            "34" => continue,
            "2" => "Blues",
            "3" => "Comedy",
            "4" => "Children",
            "5" => "Classical",
            "6" => "Country",
            "7" => "Electronic",
            "8" => "Holiday",
            "9" => "Opera",
            "10" => "Singer/Songwriter",
            "11" => "Jazz",
            "12" => "Latino",
            "13" => "New Age",
            "14" => "Pop",
            "15" => "R&B/Soul",
            "16" => "Soundtrack",
            "17" => "Dance",
            "18" => "Hip-Hop/Rap",
            "19" => "World",
            "20" => "Alternative",
            "21" => "Rock",
            "22" => "Religious",
            "24" => "Reggae",
            "27" => "J-Pop",
            "51" => "K-Pop",
            _ => text(tag, "name"),
        };
        if !name.is_empty() {
            return name;
        }
    }
    ""
}

fn combine(feeds: Vec<(&str, Value)>) -> Vec<Value> {
    let mut tracks: HashMap<String, Value> = HashMap::new();
    let now = timestamp();
    for (country, data) in feeds {
        let mut seen = HashSet::new();
        for (index, row) in rows(&data["feed"]["results"]).iter().take(100).enumerate() {
            let id = text(row, "id");
            let artist = text(row, "artistName").trim();
            let title = text(row, "name").trim();
            if id.is_empty()
                || !id.bytes().all(|c| c.is_ascii_digit())
                || artist.is_empty()
                || title.is_empty()
            {
                continue;
            }
            // Countries sometimes use different catalog IDs for the same recording.
            let key = format!("{}|{}", words(artist).join(" "), words(title).join(" "));
            if !seen.insert(key.clone()) {
                continue;
            }
            let entry = tracks.entry(key).or_insert_with(|| {
                json!({
                    "id":format!("it:{id}"),"title":title,"artist":artist,"genre":genre(row),
                    "source":"itunes","duration":0,"addedAt":now,
                    "sourceUrl":format!("https://music.apple.com/{country}/song/{id}"),
                    "artwork":text(row,"artworkUrl100").replace("100x100","500x500"),
                    "markets":0,"bestRank":101,"points":0
                })
            });
            let rank = index as u64 + 1;
            entry["markets"] = json!(entry["markets"].as_u64().unwrap_or(0) + 1);
            entry["bestRank"] = json!(entry["bestRank"].as_u64().unwrap_or(101).min(rank));
            entry["points"] = json!(entry["points"].as_u64().unwrap_or(0) + 101 - rank);
        }
    }
    let mut list = tracks.into_values().collect::<Vec<_>>();
    list.sort_by(|a, b| {
        b["points"]
            .as_u64()
            .cmp(&a["points"].as_u64())
            .then_with(|| text(a, "id").cmp(text(b, "id")))
    });
    list
}

pub(super) async fn load(http: &Client) -> Vec<Value> {
    let jobs=stream::iter(0..MARKETS.len()).map(|i|async move{
        let country=MARKETS[i];
        let url=format!("https://rss.applemarketingtools.com/api/v2/{country}/music/most-played/100/songs.json");
        let data=fetch(http,&url,&[]).await.ok()?;
        Some((country,data))
    }).buffer_unordered(3);
    tokio::pin!(jobs);
    let mut feeds = Vec::new();
    // Keep successful countries even when another market times out.
    let deadline = tokio::time::Instant::now() + Duration::from_secs(8);
    while let Ok(Some(feed)) = tokio::time::timeout_at(deadline, jobs.next()).await {
        if let Some(feed) = feed {
            feeds.push(feed)
        }
    }
    feeds.sort_by_key(|(c, _)| MARKETS.iter().position(|v| v == c));
    combine(feeds)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn one_vote_per_market() {
        let a = json!({"name":"City","artistName":"Example","id":"23","genres":[{"genreId":"34"},{"genreId":"18"}]});
        let mut b = a.clone();
        b["id"] = json!("44");
        let list = combine(vec![
            ("us", json!({"feed":{"results":[a,a]}})),
            ("gb", json!({"feed":{"results":[null,b]}})),
            ("de", Value::Null),
        ]);
        assert_eq!(list.len(), 1);
        assert_eq!(list[0]["markets"], 2);
        assert_eq!(list[0]["points"], 199);
        assert_eq!(list[0]["bestRank"], 1);
        assert_eq!(list[0]["genre"], "Hip-Hop/Rap");
    }

    #[tokio::test]
    #[ignore = "only chart metadata, needs network"]
    async fn live_market_coverage() {
        let conn = crate::network::client(None).unwrap();
        let data = load(&conn).await;
        let votes: u64 = data.iter().filter_map(|row| row["markets"].as_u64()).sum();
        println!(
            "{} recordings, {} chart entries, {} cross-market",
            data.len(),
            votes,
            data.iter()
                .filter(|row| row["markets"].as_u64().unwrap() > 1)
                .count()
        );
        assert!(votes > 100);
        assert!(data
            .iter()
            .all(|row| row["source"] == "itunes" && !text(row, "title").is_empty()));
    }
}
