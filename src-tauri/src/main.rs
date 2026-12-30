#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod assets;
mod overlay;
#[cfg(windows)]
mod discord;

#[tauri::command]
fn main_hidden(window:WebviewWindow)->bool{
    window.is_minimized().unwrap_or(false) || !window.is_visible().unwrap_or(true)
}

mod lyrics;
mod music;
mod network;
mod relay;
mod storage_info;
mod store;

use serde_json::{json, Value};
use std::sync::{
    atomic::{AtomicBool, Ordering},
    Arc, Mutex,
};
use tauri::{

    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Emitter, Manager, State, WebviewWindow, WindowEvent,
};

struct Desktop {
    store: Mutex<store::Store>,
    http: Mutex<Option<music::Session>>,
    to_tray: AtomicBool,
    ready: AtomicBool,
}

type Shared = Arc<Desktop>;

#[tauri::command]
async fn get_data(state: State<'_, Shared>) -> Result<Value, String> {
    let backend = state.inner().clone();
    tauri::async_runtime::spawn_blocking(move || {
        let data = backend.store.lock().map_err(|e| e.to_string())?.load()?;
        backend.to_tray.store(
            data["settings"]["minimizeToTray"] == true,
            Ordering::Relaxed,
        );
        let route =
            serde_json::from_value::<network::Route>(data["settings"]["proxy"].clone()).ok();
        // An invalid old proxy must not prevent the owner from opening the profile.
        *backend.http.lock().map_err(|e| e.to_string())? = network::client(route.as_ref()).ok().map(music::Session::new);
        Ok::<Value, String>(data)
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn set_data(state: State<'_, Shared>, data: Value) -> Result<(), String> {
    let backend = state.inner().clone();
    tauri::async_runtime::spawn_blocking(move || {
        let mut store = backend.store.lock().map_err(|e| e.to_string())?;
        store.save(data)
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
fn apply_route(state: State<'_, Shared>, route: network::Route) -> Result<(), String> {
    let client = network::client(Some(&route))?;
    *state.http.lock().map_err(|e| e.to_string())? = Some(music::Session::new(client));
    Ok(())
}

#[tauri::command]
fn apply_system_settings(state: State<'_, Shared>, settings: Value) {
    state
        .to_tray
        .store(settings["minimizeToTray"] == true, Ordering::Relaxed);
}

#[tauri::command]
fn set_zoom(window: WebviewWindow, factor: f64) -> Result<(), String> {
    window
        .set_zoom(factor.clamp(0.5, 3.0))
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn window_control(window: WebviewWindow, action: String) -> Result<(), String> {
    match action.as_str() {
        "drag" => window.start_dragging(),
        "minimize" => window.minimize(),
        "maximize" if window.is_maximized().unwrap_or(false) => window.unmaximize(),
        "maximize" => window.maximize(),
        "close" => window.close(),
        _ => return Err("Unknown window action".into()),
    }
    .map_err(|e| e.to_string())
}

fn show(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
        let _ = window.emit("lotus:visibility",());
    }
}

#[tauri::command]
fn bridge_ready(state: State<'_, Shared>) {
    state.ready.store(true, Ordering::Release);
}

#[tauri::command]
fn finish_exit(app: AppHandle) {
    app.exit(0);
}

#[tauri::command]
fn exit_failed(app: AppHandle) {
    show(&app);
    let _ = app.emit(
        "toast",
        json!({"type":"error","text":"Не удалось сохранить профиль. Окно оставлено открытым."}),
    );
}

fn request_exit(app: &AppHandle) {
    if app.state::<Shared>().ready.load(Ordering::Acquire) {
        let _ = app.emit("lotus:close-requested", ());
    } else {
        app.exit(0);
    }
}

#[tauri::command]
async fn import_link(state: State<'_, Shared>, url: String) -> Result<Value, String> {
    music::beta_import(state, url).await
}

// Explicit errors for providers outside step 1. Never silently report a successful download.
macro_rules! pending_services {
    ($($service:ident),* $(,)?) => {$(
        #[tauri::command]
        fn $service() -> Result<(), String> {
            Err(format!("Модуль {} ещё не перенесён в Tauri", stringify!($service)))
        }
    )*};
}
pending_services!(
    open_external,
    fresh_releases,
    choose_cache_folder,
    set_cache_folder,
    zapret
);

#[tauri::command]
fn log_audio_error(payload: Value) {
    eprintln!("Lotus audio error code: {}", payload["code"]);
}

fn main() {
    tauri::Builder::default()
        .setup(|app| {
            #[cfg(windows)]
            app.manage(discord::Discord::default());
            #[cfg(windows)]
            if let Some(win)=app.get_webview_window("main"){overlay::remove_outline(&win);}
            let roaming = std::env::var_os("APPDATA")
                .map(std::path::PathBuf::from)
                .unwrap_or(app.path().config_dir()?);
            let store = if app.config().identifier == "com.lotuscloud.desktop.beta" {
                store::Store::beta(&roaming)
            } else {
                store::Store::new(&roaming)
            };
            app.manage(relay::Relay::start()?);
            app.manage(storage_info::Location(store.dir.clone()));
            app.manage(Arc::new(Desktop {
                store: Mutex::new(store),
                http: Mutex::new(None),
                to_tray: AtomicBool::new(false),
                ready: AtomicBool::new(false),
            }));
            TrayIconBuilder::new()
                .icon(tauri::image::Image::from_bytes(include_bytes!(
                    "../../build/icon.ico"
                ))?)
                .tooltip("Lotus")
                .on_tray_icon_event(|tray,event|{
                    if let TrayIconEvent::Click{button,button_state:MouseButtonState::Up,position,..}=event {
                        let app=tray.app_handle().clone();
                        if button==MouseButton::Left {show(&app)}
                        else if button==MouseButton::Right {tauri::async_runtime::spawn(async move{
                            if overlay::popup(&app,position.x,position.y).is_err(){show(&app)}
                        });}
                    }
                }).build(app)?;
            Ok(())
        })
        .on_window_event(|window, event| {
            if window.label()=="main" && matches!(event,WindowEvent::Resized(_)|WindowEvent::Focused(_)){
                let _=window.emit_to("main","lotus:visibility",());
            }
            if window.label()=="tray"{
                match event{
                    WindowEvent::Focused(false)=>{let _=window.hide();}
                    WindowEvent::CloseRequested{api,..}=>{api.prevent_close();let _=window.hide();}
                    _=>{}
                }
                return;
            }
            if let WindowEvent::CloseRequested { api, .. } = event {
                if window.label()=="overlay"{api.prevent_close();let _=window.hide();let _=window.emit_to("main","lotus:overlay-close",());return;}
                api.prevent_close();
                if window.state::<Shared>().to_tray.load(Ordering::Relaxed) {
                    let _ = window.hide();
                    let _=window.emit_to("main","lotus:visibility",());
                } else {
                    request_exit(window.app_handle());
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            get_data,
            set_data,
            bridge_ready,
            finish_exit,
            exit_failed,
            #[cfg(windows)]
            discord::discord_rpc,
            main_hidden,
            overlay::overlay_window,
            window_control,
            set_zoom,
            apply_system_settings,
            apply_route,
            network::test_route,
            storage_info::cache_info,
            storage_info::storage_info,
            storage_info::cached_ids,
            music::search,
            music::beta_import,
            music::resolve_stream,
            music::cancel_resolution,
            relay::relay_origin,
            music::prefetch_stream,
            music::cancel_prefetch,
            music::trends,
            music::bio,
            import_link,
            music::cache_track,
            storage_info::clear_cache,
            open_external,
            music::save_track,
            log_audio_error,
            assets::collectible,
            assets::pick_image,
            assets::pick_font,
            lyrics::get_lyrics,
            music::similar_artists,
            music::cancel_search,
            fresh_releases,
            music::cache_cover,
            music::artist_photo,
            choose_cache_folder,
            set_cache_folder,
            storage_info::open_app_folder,
            zapret
        ])
        .run(tauri::generate_context!())
        .expect("Lotus failed to start");
}
