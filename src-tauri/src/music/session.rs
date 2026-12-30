use super::*;
use std::{collections::VecDeque, sync::Arc, time::Instant};
use tokio::sync::Mutex;

const TTL: Duration = Duration::from_secs(30 * 60);
type Slot = Arc<Mutex<Option<(Instant, Stream)>>>;
type Key = (String, String, String);

// A route change replaces the entire session, including signed URLs bound to the old IP.
#[derive(Clone)]
pub struct Session {
    pub(super) http: Connection,
    pub(super) foreground: tokio::sync::watch::Sender<u64>,
    pub(super) background: tokio::sync::watch::Sender<u64>,
    pub(super) searches:
        Arc<Mutex<std::collections::HashMap<u64, tokio::sync::oneshot::Sender<()>>>>,
    hints: Arc<Mutex<VecDeque<(Instant, Vec<Value>)>>>,
    slots: Arc<Mutex<VecDeque<(Key, Slot)>>>,
}

impl Session {
    pub fn new(http: Connection) -> Self {
        Self {
            http,
            foreground: tokio::sync::watch::channel(0).0,
            background: tokio::sync::watch::channel(0).0,
            searches: Default::default(),
            hints: Default::default(),
            slots: Default::default(),
        }
    }
    // A native catalog result may already name the exact recording. Never trust
    // a loose title match, a different edition, or an unknown running time here.
    pub(super) async fn remember_catalog(&self, list: &[Value]) {
        if list.is_empty() {
            return;
        }
        let mut hints = self.hints.lock().await;
        if hints.len() >= 16 {
            hints.pop_front();
        }
        hints.push_back((Instant::now(), list.to_vec()));
    }
    async fn matches(&self, track: &Value) -> Vec<Value> {
        let duration = track["duration"].as_u64().unwrap_or(0);
        if duration == 0 {
            return vec![];
        }
        let artist = words(text(track, "artist"));
        let title = words(text(track, "title"));
        if artist.is_empty() || title.is_empty() {
            return vec![];
        }
        let hints = self.hints.lock().await;
        let mut found = Vec::new();
        for (created, rows) in hints.iter().rev() {
            if created.elapsed() > Duration::from_secs(300) {
                break;
            }
            for row in rows {
                if text(row, "id") != text(track, "id")
                    && row["duration"]
                        .as_u64()
                        .is_some_and(|n| n > 0 && n.abs_diff(duration) <= 3)
                    && words(text(row, "artist")) == artist
                    && words(text(row, "title")) == title
                    && !found
                        .iter()
                        .any(|t| text(t, "source") == text(row, "source"))
                {
                    found.push(row.clone());
                }
            }
            if found.len() == 2 {
                break;
            }
        }
        found
    }

    async fn slot(&self, key: Key, retry: bool) -> Slot {
        let mut slots = self.slots.lock().await;
        if retry {
            slots.retain(|(k, _)| k.0 != key.0)
        }
        let slot = slots
            .iter()
            .position(|(k, _)| k == &key)
            .and_then(|i| slots.remove(i))
            .map(|(_, slot)| slot)
            .unwrap_or_default();
        if slots.len() >= 64 {
            slots.pop_front();
        }
        slots.push_back((key, slot.clone()));
        slot
    }
    pub(super) async fn stream(
        &self,
        track: &Value,
        priority: &str,
        quality: &str,
        retry: bool,
    ) -> Result<Stream> {
        let id = text(track, "id");
        if id.is_empty() || track["pinned"] == true {
            return resolve(&self.http, track, priority, quality, retry, &[]).await;
        }
        let slot = self
            .slot((id.into(), priority.into(), quality.into()), retry)
            .await;
        // Only requests for this same track and playback settings wait for each other.
        let mut entry = slot.lock().await;
        if let Some((created, stream)) = entry.as_ref() {
            if created.elapsed() < TTL {
                return Ok(stream.clone());
            }
        }
        *entry = None;
        let mut hints = if retry {
            vec![]
        } else {
            self.matches(track).await
        };
        if !retry {
            for item in rows(&track["versions"]).iter().rev() {
                if ranked(track, std::slice::from_ref(item)).len() == 1
                    && item["duration"]
                        .as_u64()
                        .zip(track["duration"].as_u64())
                        .is_some_and(|(a, b)| a > 0 && b > 0 && a.abs_diff(b) <= 4)
                {
                    hints.insert(0, item.clone());
                }
            }
        }
        let stream = resolve(&self.http, track, priority, quality, retry, &hints).await?;
        *entry = Some((Instant::now(), stream.clone()));
        Ok(stream)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[tokio::test]
    async fn exact_metadata_only() {
        let session = Session::new(crate::network::client(None).unwrap());
        let target = json!({"id":"it:1","artist":"Alpha","title":"Lights","duration":180});
        let good = json!({"id":"yt:2","artist":"ALPHA","title":"Lights","duration":182,"source":"youtube"});
        session.remember_catalog(&[good.clone(),
           json!({"id":"sc:1","artist":"Alpha","title":"Lights (live)","duration":180,"source":"soundcloud"}),
           json!({"id":"sc:2","artist":"Alpha","title":"Lights","duration":210,"source":"soundcloud"})
        ]).await;
        assert_eq!(session.matches(&target).await, vec![good]);
        session.hints.lock().await[0].0 = Instant::now() - Duration::from_secs(310);
        assert!(session.matches(&target).await.is_empty());
    }

    #[tokio::test]
    async fn reuse_and_invalidate() {
        let session = Session::new(crate::network::client(None).unwrap());
        let key = ("yt:abc".to_owned(), "youtube".to_owned(), "high".to_owned());
        let slot = session.slot(key.clone(), false).await;
        let same = session.clone().slot(key.clone(), false).await;
        assert!(Arc::ptr_eq(&slot, &same));
        let mut other = key.clone();
        other.2 = "low".into();
        assert!(!Arc::ptr_eq(&slot, &session.slot(other, false).await));
        let track = json!({"id":"yt:abc"});
        *slot.lock().await = Some((
            Instant::now(),
            (Source::Cached(PathBuf::new()), "hit", "yt:abc".into()),
        ));
        assert_eq!(
            session
                .stream(&track, "youtube", "high", false)
                .await
                .unwrap()
                .1,
            "hit"
        );
        slot.lock().await.as_mut().unwrap().0 = Instant::now() - TTL;
        assert!(session
            .stream(&track, "youtube", "high", false)
            .await
            .is_err());
        assert!(!Arc::ptr_eq(&slot, &session.slot(key, true).await));
    }
}
