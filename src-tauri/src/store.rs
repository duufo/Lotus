use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::{
    fs,
    io::{self, Write},
    path::{Path, PathBuf},
    time::{SystemTime, UNIX_EPOCH},
};
use tempfile::NamedTempFile;

const FILE: &str = "vibecloud-data.json";
type Result<T> = std::result::Result<T, String>;
fn err(e: impl std::fmt::Display) -> String {
    e.to_string()
}

fn read(path: &Path) -> Result<Option<Vec<u8>>> {
    match fs::read(path) {
        Ok(bytes) => Ok(Some(bytes)),
        Err(e) if e.kind() == io::ErrorKind::NotFound => Ok(None),
        Err(e) => Err(err(e)),
    }
}

fn parse(bytes: &[u8]) -> Result<Value> {
    serde_json::from_slice(bytes.strip_prefix(b"\xef\xbb\xbf").unwrap_or(bytes)).map_err(err)
}

fn profile(root: &Value) -> Result<&Value> {
    if let Some(data) = root.get("data") {
        return data
            .is_object()
            .then_some(data)
            .ok_or_else(|| "Invalid data".into());
    }
    let accounts = root
        .get("accounts")
        .and_then(Value::as_object)
        .ok_or("Unknown Lotus profile format")?;
    let account = root
        .get("activeAccountId")
        .and_then(Value::as_str)
        .and_then(|id| accounts.get(id))
        .or_else(|| accounts.values().next());
    account
        .and_then(|a| a.get("data"))
        .filter(|v| v.is_object())
        .ok_or_else(|| "Missing legacy profile".into())
}

const RETIRED_UI: &[&str] = &["reactBitsUi", "surfaceStyle", "glassDepth", "glassOpacity", "muAuto", "muColor", "muTone", "muRadius", "lgBlur", "lgPerformance"];

fn remove_legacy_ui(settings: &mut serde_json::Map<String, Value>) {
    for &key in RETIRED_UI {
        settings.remove(key);
    }
}

fn normalize(mut data: Value, created: u64) -> Result<Value> {
    let mut defaults = parse(include_bytes!("../src-defaults.json"))?;
    defaults["profile"]["createdAt"] = json!(created);
    if !data.is_object() {
        return Err("Invalid profile".into());
    }
    if data["stats"].get("secondsListened").is_none() {
        let seconds = (data["stats"]["minutesListened"].as_f64().unwrap_or(0.) * 60.).round();
        if data["stats"].is_object() {
            data["stats"]["secondsListened"] = json!(seconds as u64);
        }
    }
    for key in ["profile", "settings", "stats"] {
        if data[key].is_null() {
            data[key] = json!({});
        }
        let current = data[key]
            .as_object_mut()
            .ok_or_else(|| format!("Invalid {key}"))?;
        for (k, v) in defaults[key].as_object().unwrap() {
            if current.get(k).map_or(true, Value::is_null) {
                current.insert(k.clone(), v.clone());
            }
        }
    }
    for key in ["tracks", "likedIds", "playlists", "recentIds"] {
        if data[key].is_null() {
            data[key] = json!([]);
        }
        if !data[key].is_array() {
            return Err(format!("Invalid {key}"));
        }
    }
    if !data["recentTracks"].is_array() {
        let mut recent = Vec::new();
        for id in data["recentIds"].as_array().unwrap() {
            if recent.iter().any(|t: &Value| &t["id"] == id) {
                continue;
            }
            if let Some(track) = data["tracks"]
                .as_array()
                .unwrap()
                .iter()
                .find(|t| &t["id"] == id)
            {
                recent.push(track.clone());
                if recent.len() == 30 {
                    break;
                }
            }
        }
        data["recentTracks"] = Value::Array(recent);
    }
    if !data["profile"]["links"].is_array() {
        return Err("Invalid profile links".into());
    }
    for k in ["dailyPlays", "trackPlays", "artistSeconds", "trackMeta"] {
        if data["stats"][k].is_null() {
            data["stats"][k] = json!({});
        }
        if !data["stats"][k].is_object() {
            return Err(format!("Invalid stats.{k}"));
        }
    }
    data["profile"]["avatarShape"] = json!("circle");
    data["profile"]["avatarRing"] = json!(false);
    let s = &mut data["settings"];
    if let Some(settings) = s.as_object_mut() {
        remove_legacy_ui(settings);
    }
    if !matches!(s["theme"].as_str(), Some("system" | "dark" | "light")) {
        s["theme"] = json!("dark");
    }
    if s["designRevision"].is_null()
        && s["colorPreset"] == "lime"
        && s["accentColor"]
            .as_str()
            .is_some_and(|v| v.eq_ignore_ascii_case("#D4FF33"))
    {
        s["accentColor"] = json!("#FFFFFF");
        s["colorPreset"] = json!("neutral");
    }
    s["designRevision"] = json!(1);
    Ok(data)
}

fn write_atomic(path: &Path, bytes: &[u8], create_only: bool) -> Result<()> {
    let dir = path.parent().ok_or("Invalid storage directory")?;
    fs::create_dir_all(dir).map_err(err)?;
    let mut tmp = NamedTempFile::new_in(dir).map_err(err)?;
    tmp.write_all(bytes).map_err(err)?;
    tmp.as_file().sync_all().map_err(err)?;
    if create_only {
        tmp.persist_noclobber(path).map_err(err)?;
    } else {
        tmp.persist(path).map_err(err)?;
    }
    Ok(())
}

// Merge independent fields only. Missing keys mean deletion, not JSON null.
// Arrays (including the ordered library) are indivisible to avoid lost edits.
fn merge_profile(base: Option<&Value>, local: Option<&Value>, disk: Option<&Value>) -> Result<Option<Value>> {
    if local == base { return Ok(disk.cloned()); }
    if disk == base || disk == local { return Ok(local.cloned()); }
    if let (Some(Value::Object(left)), Some(Value::Object(right))) = (local, disk) {
        if base.is_none() || base.is_some_and(Value::is_object) {
            let mut out = serde_json::Map::new();
            for key in left.keys().chain(right.keys().filter(|k| !left.contains_key(*k))) {
                if let Some(value) = merge_profile(base.and_then(|b| b.get(key)), left.get(key), right.get(key))? {
                    out.insert(key.clone(), value);
                }
            }
            return Ok(Some(Value::Object(out)));
        }
    }
    Err("Профиль изменён в другом окне. Открой Lotus заново.".into())
}

#[derive(PartialEq)]
struct Revision {
    legacy: bool,
    hash: Option<Vec<u8>>,
}

pub struct Store {
    pub dir: PathBuf,
    legacy: PathBuf,
    revision: Option<Revision>,
    // Last snapshot seen by this window, distinct from any concurrent edits on disk.
    baseline: Option<Value>,
    rebased: bool,
    created: u64,
}

impl Store {
    // Import only the active profile once. Beta never saves to the stable directory.
    pub fn beta(roaming: &Path) -> Self {
        let mut store = Self::new(roaming);
        let current = store.dir.join(FILE);
        if current.is_file() {
            store.legacy = current;
        }
        store.dir = roaming.join("lotuscloud-beta");
        store
    }

    pub fn new(roaming: &Path) -> Self {
        Self {
            dir: roaming.join("lotuscloud"),
            legacy: roaming.join("vibecloud").join(FILE),
            revision: None,
            baseline: None,
            rebased: false,
            created: SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .unwrap_or_default()
                .as_millis() as u64,
        }
    }

    fn snapshot(&self) -> Result<(Revision, Option<Vec<u8>>)> {
        let mut bytes = read(&self.dir.join(FILE))?;
        let mut legacy = false;
        if bytes.is_none() {
            bytes = read(&self.legacy)?;
            legacy = bytes.is_some();
        }
        let hash = bytes.as_ref().map(|b| Sha256::digest(b).to_vec());
        Ok((Revision { legacy, hash }, bytes))
    }

    pub fn load(&mut self) -> Result<Value> {
        self.revision = None;
        self.baseline = None;
        self.rebased = false;
        let (revision, bytes) = self.snapshot()?;
        let data = match bytes {
            None => json!({"settings":{"gapless":true}}),
            Some(b) => profile(&parse(&b)?)?.clone(),
        };
        let data = normalize(data, self.created)?;
        self.baseline = Some(data.clone());
        if revision.legacy && self.dir.ends_with("lotuscloud-beta") {
            let snapshot = serde_json::to_vec(&json!({"data":data})).map_err(err)?;
            write_atomic(&self.dir.join(FILE), &snapshot, true)?;
            self.revision = Some(Revision {
                legacy: false,
                hash: Some(Sha256::digest(&snapshot).to_vec()),
            });
            return Ok(data);
        }
        self.revision = Some(revision);
        Ok(data)
    }

    pub fn save(&mut self, mut data: Value) -> Result<()> {
        if let Some(settings) = data["settings"].as_object_mut() {
            remove_legacy_ui(settings);
        }
        for k in ["profile", "stats", "settings"] {
            if !data[k].is_object() {
                return Err(format!("Missing {k}"));
            }
        }
        for k in ["tracks", "likedIds", "playlists", "recentIds"] {
            if !data[k].is_array() {
                return Err(format!("Missing {k}"));
            }
        }
        // Serialize read/merge/replace across Lotus windows, not just IPC calls.
        fs::create_dir_all(&self.dir).map_err(err)?;
        let lock = fs::OpenOptions::new().create(true).truncate(false).read(true).write(true)
            .open(self.dir.join("profile.lock")).map_err(err)?;
        lock.lock().map_err(err)?;
        let (revision, original) = self.snapshot()?;
        let base = self.baseline.as_ref().ok_or("Профиль не загружен")?;
        if self.revision.is_none() || (original.is_none() && self.revision.as_ref() != Some(&revision)) {
            return Err("Файл профиля изменился. Открой Lotus заново.".into());
        }
        let mut merged = None;
        let target = self.dir.join(FILE);
        let mut root = json!({});
        if let Some(bytes) = original.as_ref() {
            root = parse(bytes)?;
            let previous = profile(&root)?;
            let retired = previous["settings"].as_object()
                .is_some_and(|s| RETIRED_UI.iter().any(|key| s.contains_key(*key)));
            let disk = normalize(previous.clone(), self.created)?;
            if (self.rebased || self.revision.as_ref() != Some(&revision)) && disk != *base && disk != data {
                if data == *base && self.revision.as_ref() != Some(&revision) {
                    return Err("Файл профиля изменился. Открой Lotus заново.".into());
                }
                merged = merge_profile(Some(base), Some(&data), Some(&disk))?;
            }
            if !retired && &disk == merged.as_ref().unwrap_or(&data) {
                self.rebased = disk != data;
                self.revision = Some(revision);
                self.baseline = Some(data);
                return Ok(());
            }
            let backup = self.dir.join("vibecloud-data.json.before-tauri.bak");
            if !backup.try_exists().map_err(err)? {
                write_atomic(&backup, bytes, true)?;
            }
        }
        // Keep unknown envelope fields and legacy accounts for rollback.
        let rebased = merged.as_ref().is_some_and(|value| *value != data);
        root["data"] = merged.unwrap_or_else(|| data.clone());
        let bytes = serde_json::to_vec(&root).map_err(err)?;
        if self.snapshot()?.0 != revision {
            return Err("Профиль обновлён другим процессом".into());
        }
        write_atomic(&target, &bytes, revision.legacy || original.is_none())?;
        self.rebased = rebased;
        self.baseline = Some(data);
        self.revision = Some(Revision {
            legacy: false,
            hash: Some(Sha256::digest(&bytes).to_vec()),
        });
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn gapless_only_defaults_on_for_new_profiles() {
        let temp = tempfile::tempdir().unwrap();
        let mut store = Store::new(temp.path());
        let mut data = store.load().unwrap();
        assert_eq!(data["settings"]["gapless"], true);
        data["settings"]["gapless"] = json!(false);
        store.save(data).unwrap();
        assert_eq!(store.load().unwrap()["settings"]["gapless"], false);
    }

    #[test]
    fn retired_ui_does_not_return_after_save() {
        let temp = tempfile::tempdir().unwrap();
        let mut store = Store::new(temp.path());
        let target = store.dir.join(FILE);
        let raw = br##"{"data":{"settings":{"reactBitsUi":false,"surfaceStyle":"glass","accentColor":"#719ada","miniBlur":false},"likedIds":["saved"]}}"##;
        write_atomic(&target, raw, true).unwrap();
        let mut data = store.load().unwrap();
        assert!(data["settings"].get("reactBitsUi").is_none());
        data["settings"]["surfaceStyle"] = json!("material");
        store.save(data).unwrap();
        let file = parse(&fs::read(&target).unwrap()).unwrap();
        let settings = &file["data"]["settings"];
        assert!(settings.get("reactBitsUi").is_none() && settings.get("surfaceStyle").is_none());
        assert_eq!(settings["accentColor"], "#719ada");
        assert_eq!(settings["miniBlur"], false);
        assert_eq!(file["data"]["likedIds"][0], "saved");
    }

    #[test]
    fn independent_settings_survive_repeated_writes_and_restart() {
        let temp = tempfile::tempdir().unwrap();
        let mut a = Store::new(temp.path());
        let mut first = a.load().unwrap();
        assert_eq!(first["settings"]["coverStyle"], "square");
        first["settings"]["accentColor"] = json!("#33aaaa");
        a.save(first.clone()).unwrap();
        let mut b = Store::new(temp.path());
        let mut second = b.load().unwrap();
        first["settings"]["coverStyle"] = json!("case");
        a.save(first.clone()).unwrap();
        for n in 1..5 {
            second["settings"]["miniRadius"] = json!(n);
            b.save(second.clone()).unwrap();
        }
        let persisted = Store::new(temp.path()).load().unwrap();
        assert_eq!(persisted["settings"]["coverStyle"], "case");
        assert_eq!(persisted["settings"]["miniRadius"], 4);
        first["settings"]["miniRadius"] = json!(12);
        assert!(a.save(first).is_err());
        assert_eq!(b.load().unwrap(), persisted);
    }

    #[test]
    fn beta_keeps_separate_history() {
        let dir = tempfile::tempdir().unwrap();
        let mut stable = Store::new(dir.path());
        let mut original = stable.load().unwrap();
        original["likedIds"] = json!(["one"]);
        stable.save(original.clone()).unwrap();
        let mut beta = Store::beta(dir.path());
        let mut copy = beta.load().unwrap();
        assert_eq!(copy, original);
        copy["likedIds"] = json!(["two"]);
        beta.save(copy.clone()).unwrap();
        assert_eq!(stable.load().unwrap(), original);
        assert_eq!(Store::beta(dir.path()).load().unwrap(), copy);
    }
    // Explicit, local compatibility check. Never save or print any profile values.
    #[test]
    #[ignore = "requires an existing Electron profile on this machine"]
    fn installed_profile_read_only() {
        let roaming = PathBuf::from(std::env::var_os("APPDATA").unwrap());
        let mut store = Store::new(&roaming);
        let (before, raw) = store.snapshot().unwrap();
        let root = parse(&raw.expect("No installed profile")).unwrap();
        let old = profile(&root).unwrap();
        let data = store.load().unwrap();
        for field in ["tracks", "likedIds", "playlists", "recentIds"] {
            if old[field].is_array() {
                assert!(old[field] == data[field], "Changed {field}");
            }
        }
        if old["settings"]["proxy"].is_object() {
            assert!(old["settings"]["proxy"] == data["settings"]["proxy"]);
        }
        assert!(before == store.snapshot().unwrap().0);
    }

    #[test]
    fn legacy_roundtrip_and_conflict() {
        let temp = tempfile::tempdir().unwrap();
        let mut store = Store::new(temp.path());
        let raw = br#"{"unknown":7,"activeAccountId":"a","accounts":{"a":{"data":{"profile":{"role":"developer"},"likedIds":["s"],"tracks":[{"id":"s"}],"recentIds":["s"],"settings":{"proxy":{"mode":"socks5"}},"stats":{"minutesListened":2}}}}}"#;
        write_atomic(&store.legacy, raw, true).unwrap();
        let mut data = store.load().unwrap();
        assert_eq!(data["stats"]["secondsListened"], 120);
        assert_eq!(data["recentTracks"][0]["id"], "s");
        store.save(data.clone()).unwrap();
        let path = store.dir.join(FILE);
        assert!(!path.exists());
        data["profile"]["nickname"] = json!("New");
        store.save(data.clone()).unwrap();
        assert_eq!(store.load().unwrap(), data);
        assert_eq!(parse(&fs::read(&path).unwrap()).unwrap()["unknown"], 7);
        assert_eq!(
            fs::read(store.dir.join("vibecloud-data.json.before-tauri.bak")).unwrap(),
            raw
        );
        fs::write(&path, b"{").unwrap();
        assert!(store.save(data).is_err());
        assert!(store.load().is_err());
        assert_eq!(fs::read(&path).unwrap(), b"{");
    }
    #[test]
    fn profile_studio_survives_restart_and_reset() {
        let temp = tempfile::tempdir().unwrap();
        let mut store = Store::new(temp.path());
        let mut data = store.load().unwrap();
        let stats = data["stats"].clone();
        data["profile"]["look"] = json!({
            "ornament": "ornament-vinyl", "effect": "effect-melody",
            "frame": "frame-track", "scene": "scene-wave",
            "crops": {"avatar": {"x": 20, "y": 45, "zoom": 160}}
        });
        data["profile"]["collection"] = json!({
            "sets": [{"name": "Музыка", "value": {"look":data["profile"]["look"]}}],
            "favorites": ["frame-track"]
        });
        store.save(data.clone()).unwrap();
        let mut reopened = Store::new(temp.path());
        let mut saved = reopened.load().unwrap();
        assert_eq!(saved["profile"], data["profile"]);
        saved["profile"]["look"] = json!({});
        reopened.save(saved).unwrap();
        let final_data = Store::new(temp.path()).load().unwrap();
        assert_eq!(final_data["profile"]["look"], json!({}));
        assert_eq!(final_data["profile"]["collection"], data["profile"]["collection"]);
        assert_eq!(final_data["stats"], stats);
    }

    #[test]
    fn new_profile_and_replacement() {
        let temp = tempfile::tempdir().unwrap();
        let mut store = Store::new(temp.path());
        let mut data = store.load().unwrap();
        store.save(data.clone()).unwrap();
        data["playlists"] = json!([{"id":"new"}]);
        store.save(data.clone()).unwrap();
        assert_eq!(store.load().unwrap(), data);
    }

    #[test]
    fn current_wins_and_external_changes_are_not_overwritten() {
        let temp = tempfile::tempdir().unwrap();
        let mut store = Store::new(temp.path());
        let target = store.dir.join(FILE);
        write_atomic(&store.legacy, br#"{"data":{"likedIds":["old"]}}"#, true).unwrap();
        let original=br#"{"extra":42,"data":{"likedIds":["current"],"settings":{"proxy":{"host":"example.org","port":1080,"mode":"socks5"}}}}"#;
        write_atomic(&target, original, true).unwrap();
        let mut data = store.load().unwrap();
        assert_eq!(data["likedIds"][0], "current");
        assert_eq!(data["settings"]["proxy"]["port"], 1080);
        store.save(data.clone()).unwrap();
        assert_eq!(fs::read(&target).unwrap().as_slice(), original);
        data["profile"]["nickname"] = json!("Lotus");
        store.save(data.clone()).unwrap();
        assert_eq!(parse(&fs::read(&target).unwrap()).unwrap()["extra"], 42);
        fs::write(&target, original).unwrap();
        assert!(store.save(data).is_err());
        assert_eq!(fs::read(&target).unwrap().as_slice(), original);
    }
}
