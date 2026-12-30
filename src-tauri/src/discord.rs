use serde_json::{json, Value};
use tokio::{
    io::{AsyncReadExt, AsyncWriteExt},
    net::windows::named_pipe::{ClientOptions, NamedPipeClient},
    sync::Mutex,
    time::{timeout, Duration},
};

const APPLICATION_ID: &str = "1587462163021303900";

#[derive(Default)]
pub struct Discord(Mutex<Option<NamedPipeClient>>);

async fn send(pipe: &mut NamedPipeClient, op: u32, value: &Value) -> Result<(), String> {
    let bytes = serde_json::to_vec(value).map_err(|e| e.to_string())?;
    let mut packet = Vec::with_capacity(bytes.len() + 8);
    packet.extend(op.to_le_bytes());
    packet.extend((bytes.len() as u32).to_le_bytes());
    packet.extend(bytes);
    pipe.write_all(&packet).await.map_err(|_| "offline".into())
}

async fn reply(pipe: &mut NamedPipeClient, nonce: Option<&str>) -> Result<(), String> {
    loop {
        let op = pipe.read_u32_le().await.map_err(|_| "offline")?;
        let len = pipe.read_u32_le().await.map_err(|_| "offline")?;
        if len > 1024 * 1024 {
            return Err("invalid".into());
        }
        let mut bytes = vec![0; len as usize];
        pipe.read_exact(&mut bytes).await.map_err(|_| "offline")?;
        let msg: Value = serde_json::from_slice(&bytes).map_err(|_| "invalid")?;
        if op == 3 {
            send(pipe, 4, &msg).await?;
            continue;
        }
        if op == 2 || msg["evt"] == "ERROR" {
            return Err(if nonce.is_none() { "id" } else { "rejected" }.into());
        }
        if op == 1
            && match nonce {
                None => msg["evt"] == "READY",
                Some(n) => msg["nonce"] == n,
            }
        {
            return Ok(());
        }
    }
}

async fn connect() -> Result<NamedPipeClient, String> {
    let mut pipe = (0..10)
        .find_map(|n| {
            ClientOptions::new()
                .open(format!(r"\\.\pipe\discord-ipc-{n}"))
                .ok()
        })
        .ok_or("offline")?;
    send(&mut pipe, 0, &json!({"v":1,"client_id":APPLICATION_ID})).await?;
    reply(&mut pipe, None).await?;
    Ok(pipe)
}

#[tauri::command]
pub async fn discord_rpc(
    state: tauri::State<'_, Discord>,
    enabled: bool,
    activity: Value,
) -> Result<(), String> {
    let mut slot = state.0.lock().await;
    let previous = slot.take();
    if !enabled {
        // Closing the IPC session removes this process's activity.
        return Ok(());
    }
    timeout(Duration::from_secs(5), async {
        let mut pipe = match previous {
            Some(pipe) => pipe,
            None => connect().await?,
        };
        let nonce = uuid::Uuid::new_v4().to_string();
        let data = json!({
            "cmd": "SET_ACTIVITY",
            "args": {"pid": std::process::id(), "activity": activity},
            "nonce": nonce
        });
        send(&mut pipe, 1, &data).await?;
        reply(&mut pipe, Some(&nonce)).await?;
        *slot = Some(pipe);
        Ok(())
    })
    .await
    .map_err(|_| "offline")?
}
